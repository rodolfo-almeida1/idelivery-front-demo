import { prisma } from '@/lib/prisma/client'
import { Prisma, OrderSource, OrderType, PaymentMethod } from '@prisma/client'
import { createOrder } from '@/server/actions/order'
import { ensureQueroDeliveryPlaceholderProductId } from './placeholder-product'
import type { NormalizedQueroDeliveryWebhookOrder } from './types'

export type ProcessQueroDeliveryWebhookResult =
  | { ok: true; status: 200; duplicate?: boolean; orderId?: string }
  | { ok: false; status: number; message: string }

/**
 * Idempotência por (integrationId, eventId); cria `Order` com canal QUERO_DELIVERY.
 */
export async function processQueroDeliveryWebhookRequest(args: {
  integration: {
    id: string
    tenantId: string
    autoAcceptOrders: boolean
  }
  normalized: NormalizedQueroDeliveryWebhookOrder
  rawPayload: unknown
}): Promise<ProcessQueroDeliveryWebhookResult> {
  const { integration, normalized, rawPayload } = args

  try {
    await prisma.queroDeliveryWebhookEvent.create({
      data: {
        integrationId: integration.id,
        eventId: normalized.eventId,
        payload: rawPayload as object,
      },
    })
  } catch (e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { ok: true, status: 200, duplicate: true }
    }
    console.error('[quero-delivery] Falha ao registrar evento de webhook:', e)
    return { ok: false, status: 500, message: 'Erro ao registrar evento' }
  }

  const existingOrder = await prisma.order.findFirst({
    where: {
      tenantId: integration.tenantId,
      orderSource: OrderSource.QUERO_DELIVERY,
      externalOrderId: normalized.externalOrderId,
    },
    select: { id: true },
  })
  if (existingOrder) {
    await prisma.queroDeliveryWebhookEvent.updateMany({
      where: { integrationId: integration.id, eventId: normalized.eventId },
      data: {
        processedAt: new Date(),
        orderId: existingOrder.id,
        error: null,
      },
    })
    return { ok: true, status: 200, duplicate: true, orderId: existingOrder.id }
  }

  const placeholderProductId = await ensureQueroDeliveryPlaceholderProductId(integration.tenantId)

  const composedNotes = [
    `Pedido Quero Delivery: ${normalized.externalOrderId}`,
    `Total informado no marketplace: R$ ${normalized.total.toFixed(2).replace('.', ',')}`,
    normalized.deliveryAddress ? `Entrega: ${normalized.deliveryAddress}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const orderItems = normalized.items.map((it) => ({
    productId: placeholderProductId,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    totalPrice: Math.round(it.unitPrice * it.quantity * 100) / 100,
    notes: it.notes ?? it.name,
  }))

  const result = await createOrder({
    tenantId: integration.tenantId,
    type: OrderType.DELIVERY,
    paymentMethod: PaymentMethod.ONLINE,
    customerName: normalized.customerName,
    customerPhone: normalized.customerPhone,
    notes: composedNotes,
    skipOperatingHoursCheck: true,
    deliveryFee: normalized.deliveryFee,
    deliveryAddress: normalized.deliveryAddress,
    deliveryCity: normalized.deliveryCity,
    orderSource: OrderSource.QUERO_DELIVERY,
    externalOrderId: normalized.externalOrderId,
    externalPayload: rawPayload as object,
    queroMarketplaceLines: true,
    marketplacePlaceholderProductId: placeholderProductId,
    queroAutoAccept: integration.autoAcceptOrders,
    items: orderItems,
  })

  if (result.error) {
    if (result.error === 'DUPLICATE_EXTERNAL_ORDER') {
      const ord = await prisma.order.findFirst({
        where: {
          tenantId: integration.tenantId,
          orderSource: OrderSource.QUERO_DELIVERY,
          externalOrderId: normalized.externalOrderId,
        },
        select: { id: true },
      })
      await prisma.queroDeliveryWebhookEvent.updateMany({
        where: { integrationId: integration.id, eventId: normalized.eventId },
        data: {
          processedAt: new Date(),
          orderId: ord?.id ?? null,
          error: null,
        },
      })
      return { ok: true, status: 200, duplicate: true, orderId: ord?.id }
    }
    await prisma.queroDeliveryWebhookEvent.updateMany({
      where: { integrationId: integration.id, eventId: normalized.eventId },
      data: {
        processedAt: new Date(),
        error: result.error,
      },
    })
    return { ok: false, status: 422, message: result.error }
  }

  await prisma.queroDeliveryWebhookEvent.updateMany({
    where: { integrationId: integration.id, eventId: normalized.eventId },
    data: {
      processedAt: new Date(),
      orderId: result.data?.id ?? null,
      error: null,
    },
  })

  return { ok: true, status: 200, orderId: result.data?.id }
}
