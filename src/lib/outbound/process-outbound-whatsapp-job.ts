import { OrderSource, type OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { notifyOrderCreated, notifyOrderStatusChanged } from '@/lib/notifications/whatsapp'
import { getTenantCapabilities } from '@/lib/subscriptions/tenant-capabilities'
import { hasCapability } from '@/lib/subscriptions/plan-capabilities'
import { resolveOrderItemDisplayName } from '@/lib/orders/order-item-display-name'
import {
  REVIEW_FOLLOW_UP_CHANNEL,
  sendReviewFollowUpWhatsApp,
} from '@/lib/reviews/review-follow-up-whatsapp'

const CHANNEL_STATUS = 'WHATSAPP_ORDER_STATUS'
const CHANNEL_CREATED = 'WHATSAPP_ORDER_CREATED'

function backoffMs(attemptAfterFailure: number): number {
  return Math.min(120_000, 2000 * 2 ** Math.min(attemptAfterFailure, 6))
}

export async function claimOutboundJobById(jobId: string): Promise<boolean> {
  const now = new Date()
  const r = await prisma.outboundIntegrationJob.updateMany({
    where: {
      id: jobId,
      status: 'PENDING',
      OR: [{ runAfter: null }, { runAfter: { lte: now } }],
    },
    data: { status: 'PROCESSING' },
  })
  return r.count === 1
}

export async function claimNextOutboundJob(): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    const now = new Date()
    const j = await tx.outboundIntegrationJob.findFirst({
      where: {
        status: 'PENDING',
        OR: [{ runAfter: null }, { runAfter: { lte: now } }],
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    })
    if (!j) return null
    const u = await tx.outboundIntegrationJob.updateMany({
      where: { id: j.id, status: 'PENDING' },
      data: { status: 'PROCESSING' },
    })
    return u.count === 1 ? j.id : null
  })
}

async function markDone(jobId: string) {
  await prisma.outboundIntegrationJob.update({
    where: { id: jobId },
    data: { status: 'DONE', lastError: null },
  })
}

async function markFailure(jobId: string, err: string, attemptsSoFar: number, maxAttempts: number) {
  const nextAttempts = attemptsSoFar + 1
  const failed = nextAttempts >= maxAttempts
  await prisma.outboundIntegrationJob.update({
    where: { id: jobId },
    data: {
      status: failed ? 'FAILED' : 'PENDING',
      attempts: nextAttempts,
      runAfter: failed ? null : new Date(Date.now() + backoffMs(nextAttempts)),
      lastError: err.slice(0, 4000),
    },
  })
}

export async function processOutboundIntegrationJob(jobId: string): Promise<void> {
  let job = await prisma.outboundIntegrationJob.findUnique({ where: { id: jobId } })
  if (!job || job.status === 'DONE' || job.status === 'FAILED') return

  if (job.status === 'PENDING') {
    const claimed = await claimOutboundJobById(jobId)
    if (!claimed) return
    job = await prisma.outboundIntegrationJob.findUnique({ where: { id: jobId } })
  }

  if (!job || job.status !== 'PROCESSING') return

  try {
    if (job.channel === CHANNEL_STATUS) {
      const status = (job.payload as { status?: OrderStatus }).status
      if (!status) throw new Error('Payload sem status')

      const forStatus = await prisma.order.findFirst({
        where: { id: job.orderId ?? '', tenantId: job.tenantId },
        include: {
          tenant: { select: { name: true, phone: true, whatsappEnabled: true } },
          deliveryZone: { select: { estimatedTime: true } },
          user: { select: { name: true, phone: true } },
        },
      })
      if (!forStatus) {
        await markDone(job.id)
        return
      }
      const phone = forStatus.customerPhone?.trim() || forStatus.user?.phone?.trim()
      if (
        !forStatus.tenant.whatsappEnabled ||
        !phone ||
        forStatus.orderSource === OrderSource.IFOOD ||
        forStatus.orderSource === OrderSource.QUERO_DELIVERY
      ) {
        await markDone(job.id)
        return
      }

      const ok = await notifyOrderStatusChanged(job.tenantId, {
        id: forStatus.id,
        orderNumber: forStatus.orderNumber,
        customerName: forStatus.user?.name || forStatus.customerName || 'Cliente',
        customerPhone: phone,
        status,
        tenant: { name: forStatus.tenant.name, phone: forStatus.tenant.phone },
        deliveryZone: forStatus.deliveryZone
          ? { estimatedTime: forStatus.deliveryZone.estimatedTime ?? undefined }
          : null,
        orderType: forStatus.type,
      })
      if (!ok) throw new Error('Falha ao enviar WhatsApp (status do pedido)')
    } else if (job.channel === CHANNEL_CREATED) {
      const fullOrder = await prisma.order.findFirst({
        where: { id: job.orderId ?? '', tenantId: job.tenantId },
        include: {
          items: { include: { product: { select: { name: true } } } },
          deliveryZone: { select: { estimatedTime: true } },
          tenant: {
            select: {
              name: true,
              directPixKey: true,
              paymentMode: true,
              manualPixSendKeyViaWhatsApp: true,
              whatsappEnabled: true,
            },
          },
        },
      })
      if (!fullOrder || !fullOrder.tenant.whatsappEnabled || !fullOrder.customerPhone) {
        await markDone(job.id)
        return
      }

      const ok = await notifyOrderCreated(job.tenantId, {
        id: fullOrder.id,
        orderNumber: fullOrder.orderNumber,
        customerName: fullOrder.customerName ?? '',
        customerPhone: fullOrder.customerPhone ?? '',
        total: fullOrder.total,
        deliveryFee: fullOrder.deliveryFee,
        estimatedTime: fullOrder.deliveryZone?.estimatedTime ?? null,
        scheduledFor: fullOrder.scheduledFor ?? null,
        items: fullOrder.items.map((i) => ({
          product: {
            name: resolveOrderItemDisplayName(i.product.name, i.notes),
          },
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          totalPrice: i.totalPrice,
        })),
        deliveryAddress: fullOrder.deliveryAddress,
        paymentMethod: fullOrder.paymentMethod,
        cardCheckoutMode: fullOrder.cardCheckoutMode,
        tenant: {
          name: fullOrder.tenant.name,
          directPixKey: fullOrder.tenant.directPixKey,
          paymentMode: fullOrder.tenant.paymentMode,
          manualPixSendKeyViaWhatsApp: fullOrder.tenant.manualPixSendKeyViaWhatsApp,
        },
        status: fullOrder.status,
      })
      if (!ok) throw new Error('Falha ao enviar WhatsApp (pedido criado)')
    } else if (job.channel === REVIEW_FOLLOW_UP_CHANNEL) {
      const caps = await getTenantCapabilities(job.tenantId)
      if (!hasCapability(caps, 'reviewsWhatsappFollowUp')) {
        await markDone(job.id)
        return
      }
      const ok = await sendReviewFollowUpWhatsApp({
        tenantId: job.tenantId,
        orderId: job.orderId,
      })
      if (!ok) throw new Error('Falha ao enviar pesquisa pós-entrega no WhatsApp')
    } else {
      await markDone(job.id)
      return
    }

    await markDone(job.id)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const fresh = await prisma.outboundIntegrationJob.findUnique({ where: { id: job.id } })
    if (fresh) await markFailure(fresh.id, msg, fresh.attempts, fresh.maxAttempts)
  }
}
