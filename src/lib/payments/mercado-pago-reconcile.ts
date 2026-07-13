import { OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  getMercadoPagoPayment,
  getOrderIdFromMercadoPagoPayment,
  resolveMercadoPagoCredentials,
} from '@/lib/payments/mercado-pago'
import { notifyPaymentReceivedOnce } from '@/lib/notifications/whatsapp'
import { creditTenantWalletForPlatformOrder } from '@/lib/payments/platform-wallet'
import { shouldHoldPartyScheduledInReceived } from '@/lib/salgateria/party-scheduled-order'

const AMOUNT_TOLERANCE = 0.02

function amountsMatch(orderTotal: number, mpAmount: unknown): boolean {
  const a = Number(mpAmount)
  if (!Number.isFinite(a)) return false
  return Math.abs(a - Number(orderTotal)) <= AMOUNT_TOLERANCE
}

function extractPaymentIdFromNotes(notes: string | null | undefined): string | null {
  if (!notes) return null
  const match = notes.match(/\bpayment=(\d{6,})\b/)
  return match?.[1] || null
}

async function markOrderPaidAndMoveToPreparing(orderId: string) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        paymentStatus: true,
        status: true,
        commercialType: true,
        scheduledFor: true,
      },
    })
    if (!current) return

    if (current.paymentStatus !== 'paid') {
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'paid' } })
    }
    const holdInReceived = shouldHoldPartyScheduledInReceived(current)
    if (current.status === OrderStatus.PENDING && !holdInReceived) {
      await tx.order.update({ where: { id: orderId }, data: { status: OrderStatus.PREPARING } })
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: OrderStatus.PREPARING,
          notes: 'Pagamento aprovado automaticamente (reconciliação)',
        },
      })
    }
  })
}

async function notifyOrderPaymentConfirmed(orderId: string) {
  await creditTenantWalletForPlatformOrder(orderId)
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { tenant: { select: { id: true, name: true, whatsappEnabled: true } } },
  })
  if (!order || !order.customerPhone || !order.tenant.whatsappEnabled || order.paymentStatus !== 'paid') return
  await notifyPaymentReceivedOnce(order.tenantId, {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName ?? '',
    customerPhone: order.customerPhone,
    total: order.total,
    paymentMethod: order.paymentMethod ?? 'N/A',
    tenant: { name: order.tenant.name },
  }).catch(() => {})
}

/**
 * Fallback para webhook: concilia pedidos PIX pendentes consultando o status real no MP.
 */
export async function reconcilePendingPixPayments(): Promise<{
  checked: number
  approved: number
  failed: number
  skipped: number
}> {
  const maxAge = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const orders = await prisma.order.findMany({
    where: {
      paymentMethod: 'PIX',
      paymentStatus: 'pending',
      createdAt: { gte: maxAge },
      cancelledAt: null,
    },
    select: {
      id: true,
      tenantId: true,
      total: true,
      internalNotes: true,
    },
    take: 120,
    orderBy: { createdAt: 'desc' },
  })

  let checked = 0
  let approved = 0
  let failed = 0
  let skipped = 0

  for (const order of orders) {
    const paymentId = extractPaymentIdFromNotes(order.internalNotes)
    if (!paymentId) {
      skipped++
      continue
    }
    const credentials = await resolveMercadoPagoCredentials(order.tenantId)
    if (!credentials.ok) {
      skipped++
      continue
    }
    try {
      checked++
      const payment = await getMercadoPagoPayment(credentials.data.accessToken, paymentId)
      const mpOrderId = getOrderIdFromMercadoPagoPayment(payment)
      if (!mpOrderId || mpOrderId !== order.id) {
        skipped++
        continue
      }
      if (!amountsMatch(order.total, payment?.transaction_amount)) {
        skipped++
        continue
      }
      const paymentStatus = String(payment?.status || '').toLowerCase()
      if (paymentStatus === 'approved') {
        await markOrderPaidAndMoveToPreparing(order.id)
        await notifyOrderPaymentConfirmed(order.id)
        approved++
      } else if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(paymentStatus)) {
        await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: 'failed' } })
        failed++
      }
    } catch {
      skipped++
    }
  }

  return { checked, approved, failed, skipped }
}

