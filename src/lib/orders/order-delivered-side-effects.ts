import { OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  creditCashbackForDeliveredOrder,
  reverseCashbackForCancelledOrder,
} from '@/lib/cashback/customer-cashback'
import {
  creditLoyaltyStampForDeliveredOrder,
  reverseLoyaltyStampForCancelledOrder,
} from '@/lib/loyalty/customer-loyalty-card'
import {
  cancelPendingReviewFollowUpForOrder,
  scheduleReviewFollowUpWhatsApp,
} from '@/lib/reviews/review-follow-up-whatsapp'
import { autoSendOrderToConsumerFiscalIfEnabled } from '@/lib/fiscal/consumer-fiscal'

/** Crédito de cashback/carimbo, pesquisa de avaliação e fiscal (sem WhatsApp imediato na entrega). */
export async function runOrderDeliveredSideEffects(orderId: string): Promise<void> {
  const orderMeta = await prisma.order.findUnique({
    where: { id: orderId },
    select: { tenantId: true, status: true },
  })
  if (!orderMeta || orderMeta.status !== OrderStatus.DELIVERED) return

  await Promise.all([
    creditCashbackForDeliveredOrder(orderId),
    creditLoyaltyStampForDeliveredOrder(orderId),
  ])

  if (orderMeta.tenantId) {
    await scheduleReviewFollowUpWhatsApp(orderId, orderMeta.tenantId).catch((err) =>
      console.warn('[runOrderDeliveredSideEffects] review follow-up:', err)
    )
  }

  void autoSendOrderToConsumerFiscalIfEnabled(orderId).catch((err) =>
    console.warn('[runOrderDeliveredSideEffects] consumer fiscal:', err)
  )
}

/** Estorna cashback, carimbos e resgate de recompensa vinculados ao pedido cancelado. */
export async function runOrderCancelledLoyaltyReversal(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true },
  })
  if (!order || order.status !== OrderStatus.CANCELLED) return

  await Promise.all([
    reverseCashbackForCancelledOrder(orderId).catch((err) =>
      console.warn('[runOrderCancelledLoyaltyReversal] cashback:', err)
    ),
    reverseLoyaltyStampForCancelledOrder(orderId).catch((err) =>
      console.warn('[runOrderCancelledLoyaltyReversal] loyalty card:', err)
    ),
    cancelPendingReviewFollowUpForOrder(orderId).catch((err) =>
      console.warn('[runOrderCancelledLoyaltyReversal] review follow-up:', err)
    ),
  ])
}
