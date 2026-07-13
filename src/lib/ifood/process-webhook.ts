import { prisma } from '@/lib/prisma/client'
import { Prisma, OrderSource, OrderStatus, PaymentMethod } from '@prisma/client'
import { createOrder } from '@/server/actions/order'
import { updateOrderStatus } from '@/server/actions/order'
import { ensureIfoodPlaceholderProductId } from './placeholder-product'
import { buildIfoodExternalPayload } from './order-context'
import { syncIfoodOrderStatusFromPanel } from './sync-status-from-panel'
import {
  isIfoodNewOrderEventCode,
  mapIfoodEventCodeToOrderStatus,
  shouldApplyInboundIfoodStatus,
} from './sync-status-from-ifood-event'
import { formatIfoodBenefitLinesForNotes, mapIfoodPaymentsToOrderFields } from './ifood-order-display'
import { formatDateTime } from '@/lib/utils/format'
import { parseIfoodExtraInfo, parseIfoodScheduleFromOrderDetails } from './parse-scheduled'
import {
  extractDeliveryCodeFromIfoodEvent,
  isIfoodDeliveryDropCodeEvent,
  mergeIfoodDeliveryVerificationCode,
} from './delivery-verification-code'
import type { NormalizedIfoodWebhookOrder } from './types'
import { registerIfoodWebhookEventForProcessing } from './persist-ifood-event'

export type ProcessIfoodWebhookResult =
  | { ok: true; status: 200 | 202; duplicate?: boolean; orderId?: string; inboundStatus?: boolean }
  | { ok: false; status: number; message: string }

async function applyInboundStatusFromIfoodEvent(args: {
  tenantId: string
  orderId: string
  eventCode: string
}): Promise<boolean> {
  const incoming = mapIfoodEventCodeToOrderStatus(args.eventCode)
  if (!incoming) return false

  const order = await prisma.order.findFirst({
    where: { id: args.orderId, tenantId: args.tenantId },
    select: { status: true },
  })
  if (!order || !shouldApplyInboundIfoodStatus(order.status, incoming)) {
    return false
  }

  const result = await updateOrderStatus(
    args.orderId,
    incoming,
    args.tenantId,
    'Atualizado automaticamente pelo iFood',
    { skipPartnerSync: true }
  )
  return result.success
}

/**
 * Idempotência por (integrationId, eventId); cria `Order` com canal IFOOD ou atualiza status.
 */
export async function processIfoodWebhookRequest(args: {
  integration: {
    id: string
    tenantId: string
    autoAcceptOrders: boolean
  }
  normalized: NormalizedIfoodWebhookOrder
  rawPayload: unknown
  /** Resposta de GET /orders/{id} — usada em externalPayload e tipo de entrega */
  orderDetails?: unknown
  /** Código do evento (webhook oficial), para sync inbound de status */
  eventCode?: string
}): Promise<ProcessIfoodWebhookResult> {
  const { integration, normalized, rawPayload, orderDetails, eventCode } = args

  const registration = await registerIfoodWebhookEventForProcessing({
    integrationId: integration.id,
    eventId: normalized.eventId,
    rawPayload,
  })
  if (registration.status === 'error') {
    return { ok: false, status: 500, message: 'Erro ao registrar evento' }
  }
  if (registration.status === 'already_processed') {
    if (registration.orderId) {
      return { ok: true, status: 200, duplicate: true, orderId: registration.orderId }
    }
    return { ok: true, status: 200, duplicate: true }
  }

  const externalPayload = buildIfoodExternalPayload(orderDetails ?? null, rawPayload)

  const existingOrder = await prisma.order.findFirst({
    where: {
      tenantId: integration.tenantId,
      orderSource: OrderSource.IFOOD,
      externalOrderId: normalized.externalOrderId,
    },
    select: { id: true, status: true },
  })

  if (existingOrder) {
    let inboundStatus = false
    if (eventCode && isIfoodDeliveryDropCodeEvent(eventCode)) {
      const dropCode = extractDeliveryCodeFromIfoodEvent(rawPayload)
      if (dropCode) {
        const current = await prisma.order.findFirst({
          where: { id: existingOrder.id },
          select: { externalPayload: true },
        })
        await prisma.order.update({
          where: { id: existingOrder.id },
          data: {
            externalPayload: mergeIfoodDeliveryVerificationCode(
              current?.externalPayload ?? externalPayload,
              dropCode
            ) as Prisma.InputJsonValue,
          },
        })
      }
    }
    if (eventCode) {
      inboundStatus = await applyInboundStatusFromIfoodEvent({
        tenantId: integration.tenantId,
        orderId: existingOrder.id,
        eventCode,
      })
    }

    await prisma.ifoodWebhookEvent.updateMany({
      where: { integrationId: integration.id, eventId: normalized.eventId },
      data: {
        processedAt: new Date(),
        orderId: existingOrder.id,
        error: null,
      },
    })
    return {
      ok: true,
      status: 200,
      duplicate: true,
      orderId: existingOrder.id,
      inboundStatus,
    }
  }

  if (eventCode && !isIfoodNewOrderEventCode(eventCode)) {
    await prisma.ifoodWebhookEvent.updateMany({
      where: { integrationId: integration.id, eventId: normalized.eventId },
      data: {
        processedAt: new Date(),
        error: 'Pedido ainda não existe no painel para este evento de status',
      },
    })
    return { ok: true, status: 202, duplicate: true }
  }

  const placeholderProductId = await ensureIfoodPlaceholderProductId(integration.tenantId)

  const schedule = parseIfoodScheduleFromOrderDetails(orderDetails ?? null)
  const extraInfo = parseIfoodExtraInfo(orderDetails ?? null)

  const benefitNoteLines = formatIfoodBenefitLinesForNotes(orderDetails ?? null)

  const composedNotes = [
    `Pedido iFood: ${normalized.externalOrderId}`,
    schedule.scheduleLabel ? `Agendado para: ${schedule.scheduleLabel}` : null,
    schedule.preparationStartDateTime
      ? `Iniciar preparo a partir de: ${formatDateTime(schedule.preparationStartDateTime)}`
      : null,
    ...benefitNoteLines,
    extraInfo ? `Obs. cliente (iFood): ${extraInfo}` : null,
    `Total informado no marketplace: R$ ${normalized.total.toFixed(2).replace('.', ',')}`,
    normalized.deliveryAddress ? `Entrega: ${normalized.deliveryAddress}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const orderItems = normalized.items.map((it) => {
    const lineTotal =
      it.totalPrice != null && it.totalPrice > 0
        ? it.totalPrice
        : Math.round(it.unitPrice * it.quantity * 100) / 100
    return {
      productId: placeholderProductId,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      totalPrice: lineTotal,
      lineDisplayName: it.name,
      notes: it.notes ?? undefined,
      variants: it.variants?.map((v) => ({ name: v.name, price: v.price })),
      extras: it.extras?.map((e) => ({ name: e.name, price: e.price })),
    }
  })

  const paymentFields = mapIfoodPaymentsToOrderFields(orderDetails ?? null)
  const initialStatus =
    paymentFields.paymentStatus === 'paid'
      ? OrderStatus.PREPARING
      : integration.autoAcceptOrders
        ? OrderStatus.CONFIRMED
        : OrderStatus.PENDING

  const result = await createOrder({
    tenantId: integration.tenantId,
    type: normalized.orderType,
    paymentMethod: paymentFields.paymentMethod,
    paymentStatus: paymentFields.paymentStatus,
    ...(paymentFields.cardCheckoutMode ? { cardCheckoutMode: paymentFields.cardCheckoutMode } : {}),
    ...(paymentFields.changeFor != null ? { changeFor: paymentFields.changeFor } : {}),
    ...(paymentFields.needsChange ? { needsChange: true } : {}),
    customerName: normalized.customerName,
    customerPhone: normalized.customerPhone,
    notes: composedNotes,
    skipOperatingHoursCheck: true,
    deliveryFee: normalized.deliveryFee,
    deliveryAddress: normalized.deliveryAddress,
    deliveryCity: normalized.deliveryCity,
    orderSource: OrderSource.IFOOD,
    externalOrderId: normalized.externalOrderId,
    externalPayload,
    ifoodMarketplaceLines: true,
    marketplacePlaceholderProductId: placeholderProductId,
    ifoodAutoAccept: integration.autoAcceptOrders,
    ...(schedule.scheduledFor ? { scheduledFor: schedule.scheduledFor.toISOString() } : {}),
    items: orderItems,
  })

  if (result.error) {
    if (result.error === 'DUPLICATE_EXTERNAL_ORDER') {
      const ord = await prisma.order.findFirst({
        where: {
          tenantId: integration.tenantId,
          orderSource: OrderSource.IFOOD,
          externalOrderId: normalized.externalOrderId,
        },
        select: { id: true },
      })
      await prisma.ifoodWebhookEvent.updateMany({
        where: { integrationId: integration.id, eventId: normalized.eventId },
        data: {
          processedAt: new Date(),
          orderId: ord?.id ?? null,
          error: null,
        },
      })
      return { ok: true, status: 200, duplicate: true, orderId: ord?.id }
    }
    await prisma.ifoodWebhookEvent.updateMany({
      where: { integrationId: integration.id, eventId: normalized.eventId },
      data: {
        processedAt: new Date(),
        error: result.error,
      },
    })
    return { ok: false, status: 422, message: result.error }
  }

  const orderId = result.data?.id
  if (
    orderId &&
    (integration.autoAcceptOrders || initialStatus === OrderStatus.PREPARING)
  ) {
    void syncIfoodOrderStatusFromPanel({
      orderId,
      tenantId: integration.tenantId,
      previousStatus: OrderStatus.PENDING,
      newStatus: initialStatus,
    }).catch((err) => console.warn('[ifood] sync status após criar pedido:', err))
  }

  await prisma.ifoodWebhookEvent.updateMany({
    where: { integrationId: integration.id, eventId: normalized.eventId },
    data: {
      processedAt: new Date(),
      orderId: orderId ?? null,
      error: null,
    },
  })

  return { ok: true, status: 200, orderId }
}

/** Evento de status recebido antes do pedido existir no painel — registra e confirma (polling ack). */
export async function registerIfoodEventWithoutOrder(args: {
  integrationId: string
  eventId: string
  rawPayload: unknown
}): Promise<ProcessIfoodWebhookResult> {
  const registration = await registerIfoodWebhookEventForProcessing({
    integrationId: args.integrationId,
    eventId: args.eventId,
    rawPayload: args.rawPayload,
  })
  if (registration.status === 'error') {
    return { ok: false, status: 500, message: 'Erro ao registrar evento' }
  }
  if (registration.status === 'already_processed') {
    return { ok: true, status: 200, duplicate: true, orderId: registration.orderId ?? undefined }
  }

  await prisma.ifoodWebhookEvent.updateMany({
    where: { integrationId: args.integrationId, eventId: args.eventId },
    data: {
      processedAt: new Date(),
      error: 'Pedido ainda não existe no painel para este evento de status',
    },
  })
  return { ok: true, status: 202, duplicate: true }
}
