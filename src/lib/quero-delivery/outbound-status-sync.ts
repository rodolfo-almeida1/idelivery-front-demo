import { OrderSource, type OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'

const POST_TIMEOUT_MS = 12_000

/**
 * Quando o lojista altera o status no painel, notifica URL opcional (ponte n8n / middleware para API Quero).
 */
export async function notifyQueroDeliveryPartnerOrderStatusAfterUpdate(args: {
  orderId: string
  tenantId: string
  previousStatus: OrderStatus
  newStatus: OrderStatus
}): Promise<void> {
  const { orderId, tenantId, previousStatus, newStatus } = args
  if (previousStatus === newStatus) return

  const order = await prisma.order.findFirst({
    where: { id: orderId, tenantId },
    select: {
      id: true,
      orderNumber: true,
      orderSource: true,
      externalOrderId: true,
    },
  })
  if (!order || order.orderSource !== OrderSource.QUERO_DELIVERY || !order.externalOrderId?.trim()) {
    return
  }

  const integ = await prisma.tenantQueroDeliveryIntegration.findUnique({
    where: { tenantId },
    select: {
      enabled: true,
      placeId: true,
      outboundStatusWebhookUrl: true,
      webhookSecret: true,
    },
  })

  const url = integ?.outboundStatusWebhookUrl?.trim()
  if (!integ?.enabled || !url) return

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), POST_TIMEOUT_MS)
  const body = {
    event: 'ORDER_STATUS_CHANGED',
    placeId: integ.placeId ?? null,
    externalOrderId: order.externalOrderId.trim(),
    orderId: order.id,
    orderNumber: order.orderNumber,
    previousStatus,
    status: newStatus,
    occurredAt: new Date().toISOString(),
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'iDelivery-quero-delivery-status/1',
    }
    const secret = integ.webhookSecret?.trim()
    if (secret) {
      headers.Authorization = `Bearer ${secret}`
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      console.warn('[quero-delivery:outbound-status] HTTP', res.status, text.slice(0, 200))
    }
  } catch (e) {
    console.warn('[quero-delivery:outbound-status] fetch failed', e)
  } finally {
    clearTimeout(timer)
  }
}
