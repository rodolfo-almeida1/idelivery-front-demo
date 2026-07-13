import { OrderSource } from '@prisma/client'
import { getValidIfoodAccessTokenForIntegration } from '@/lib/ifood/ifood-access-token'
import { fetchIfoodOrderJson } from '@/lib/ifood/merchant-oauth'
import { mapIfoodMerchantOrderDetailsToNormalized } from '@/lib/ifood/map-merchant-order-details'
import {
  processIfoodWebhookRequest,
  registerIfoodEventWithoutOrder,
} from '@/lib/ifood/process-webhook'
import { isIfoodNewOrderEventCode } from '@/lib/ifood/sync-status-from-ifood-event'
import { prisma } from '@/lib/prisma/client'

export type IfoodOfficialEventInput = {
  eventId: string
  orderId: string
  merchantId: string
  eventCode: string
}

export type ProcessIfoodOfficialEventResult = {
  shouldAck: boolean
  ok: boolean
  duplicate?: boolean
  orderId?: string | null
  message?: string
}

/**
 * Processa um evento oficial iFood (webhook ou polling) para uma integração já resolvida.
 */
export async function processIfoodOfficialEvent(args: {
  integration: {
    id: string
    tenantId: string
    autoAcceptOrders: boolean
  }
  event: IfoodOfficialEventInput
  rawPayload: unknown
  accessToken?: string
}): Promise<ProcessIfoodOfficialEventResult> {
  const { integration, event, rawPayload } = args
  let token = args.accessToken?.trim()
  if (!token) {
    token = (await getValidIfoodAccessTokenForIntegration(integration.id)) ?? undefined
  }
  if (!token) {
    return { shouldAck: false, ok: false, message: 'Token OAuth indisponível' }
  }

  const existingOrder = await prisma.order.findFirst({
    where: {
      tenantId: integration.tenantId,
      orderSource: OrderSource.IFOOD,
      externalOrderId: event.orderId,
    },
    select: { id: true },
  })

  if (!existingOrder && !isIfoodNewOrderEventCode(event.eventCode)) {
    const pending = await registerIfoodEventWithoutOrder({
      integrationId: integration.id,
      eventId: event.eventId,
      rawPayload,
    })
    return {
      shouldAck: pending.ok,
      ok: pending.ok,
      duplicate: pending.ok && 'duplicate' in pending ? pending.duplicate : undefined,
      message: pending.ok ? undefined : pending.message,
    }
  }

  let orderJson: unknown
  try {
    orderJson = await fetchIfoodOrderJson(event.orderId, token)
  } catch (e) {
    return {
      shouldAck: false,
      ok: false,
      message: e instanceof Error ? e.message : 'Erro ao buscar pedido',
    }
  }

  const mapped = mapIfoodMerchantOrderDetailsToNormalized(orderJson, event.eventId)
  if (!mapped.ok) {
    console.warn('[ifood:event] map order failed', event.orderId, mapped.message)
    return { shouldAck: true, ok: true, message: mapped.message }
  }

  const result = await processIfoodWebhookRequest({
    integration,
    normalized: mapped.data,
    rawPayload,
    orderDetails: orderJson,
    eventCode: event.eventCode,
  })

  if (!result.ok) {
    return {
      shouldAck: false,
      ok: false,
      message: 'message' in result ? result.message : 'Falha ao processar',
    }
  }

  return {
    shouldAck: true,
    ok: true,
    duplicate: result.duplicate,
    orderId: result.orderId ?? null,
  }
}
