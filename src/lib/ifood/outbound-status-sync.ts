import { OrderSource, type OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { syncIfoodOrderStatusFromPanel } from '@/lib/ifood/sync-status-from-panel'

const POST_TIMEOUT_MS = 12_000

/**
 * Quando o lojista altera o status no painel: API iFood (OAuth) e, opcionalmente, URL externa (n8n).
 */
export async function notifyIfoodPartnerOrderStatusAfterUpdate(args: {
  orderId: string
  tenantId: string
  previousStatus: OrderStatus
  newStatus: OrderStatus
}): Promise<void> {
  const { orderId, tenantId, previousStatus, newStatus } = args
  if (previousStatus === newStatus) return

  void syncIfoodOrderStatusFromPanel({
    orderId,
    tenantId,
    previousStatus,
    newStatus,
  }).catch((err) => console.warn('[ifood:sync-out] panel sync', err))

  const order = await prisma.order.findFirst({
    where: { id: orderId, tenantId },
    select: {
      id: true,
      orderNumber: true,
      orderSource: true,
      externalOrderId: true,
    },
  })
  if (!order || order.orderSource !== OrderSource.IFOOD || !order.externalOrderId?.trim()) {
    return
  }

  const integ = await prisma.tenantIfoodIntegration.findUnique({
    where: { tenantId },
    select: {
      enabled: true,
      merchantId: true,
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
    merchantId: integ.merchantId ?? null,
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
      'User-Agent': 'iDelivery-ifood-status/1',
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
      console.warn('[ifood:outbound-status] HTTP', res.status, text.slice(0, 200))
    }
  } catch (e) {
    console.warn('[ifood:outbound-status] fetch failed', e)
  } finally {
    clearTimeout(timer)
  }
}
