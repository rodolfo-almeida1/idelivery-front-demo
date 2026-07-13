import { OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { notifyPaymentReceivedOnce } from '@/lib/notifications/whatsapp'
import { getLoyaltyEarningsProjectionForOrder } from '@/lib/menu/projected-loyalty-earnings'
import { creditTenantWalletForPlatformOrder } from '@/lib/payments/platform-wallet'
import { shouldHoldPartyScheduledInReceived } from '@/lib/salgateria/party-scheduled-order'

export async function markOrderPaidAndMoveToPreparing(orderId: string) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        paymentStatus: true,
        status: true,
        commercialType: true,
        scheduledFor: true,
        partialPaymentEnabled: true,
        remainingDueAmount: true,
      },
    })
    if (!current) return

    const paymentStatusTarget =
      current.partialPaymentEnabled && current.remainingDueAmount > 0 ? 'partial_paid' : 'paid'
    if (current.paymentStatus !== paymentStatusTarget) {
      await tx.order.update({
        where: { id: orderId },
        data: { paymentStatus: paymentStatusTarget },
      })
    }

    const holdInReceived = shouldHoldPartyScheduledInReceived(current)
    if (current.status === OrderStatus.PENDING && !holdInReceived) {
      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.PREPARING },
      })
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: OrderStatus.PREPARING,
          notes: 'Pagamento aprovado automaticamente pelo Mercado Pago',
        },
      })
    }
  })
}

/** Carteira + WhatsApp após pagamento confirmado (webhook ou resposta síncrona do cartão). */
export async function runAfterOnlinePaymentConfirmed(orderId: string) {
  await creditTenantWalletForPlatformOrder(orderId)
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { tenant: { select: { id: true, name: true, whatsappEnabled: true } } },
  })
  if (
    order &&
    (order.paymentStatus === 'paid' || order.paymentStatus === 'partial_paid') &&
    order.tenant.whatsappEnabled &&
    order.customerPhone
  ) {
    const projection = await getLoyaltyEarningsProjectionForOrder(orderId).catch(() => null)
    await notifyPaymentReceivedOnce(order.tenantId, {
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName ?? '',
      customerPhone: order.customerPhone,
      total: order.total,
      paymentMethod: order.paymentMethod ?? 'N/A',
      tenant: { name: order.tenant.name },
      loyaltyProjection: projection
        ? {
            projectedCashback: projection.projectedCashback,
            cashbackEligible: projection.cashbackEligible,
            projectedStamp: projection.projectedStamp,
            loyaltyProgressAfter: projection.loyaltyProgressAfter,
            loyaltyRequired: projection.loyaltyRequired,
            loyaltyRemainingAfter: projection.loyaltyRemainingAfter,
            loyaltyReward: projection.loyaltyReward,
            willUnlockReward: projection.willUnlockReward,
            hasRewardAvailableNow: projection.hasRewardAvailableNow,
          }
        : null,
    }).catch((e) => console.warn('[runAfterOnlinePaymentConfirmed] WhatsApp:', e))
  }
}
