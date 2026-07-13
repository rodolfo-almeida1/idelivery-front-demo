import { PaymentMethod, PaymentMode } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'

/** Taxa sobre o valor do pedido para crédito na carteira (modo centralizado) — PIX. */
export const PLATFORM_FEE_RATE_PIX = 0.01

/**
 * Taxa sobre cartão **online** no modo centralizado (valor retido antes de creditar o lojista).
 * Os custos reais do Mercado Pago variam por bandeira/parcelas; 5% é o parâmetro comercial usado aqui.
 */
export const PLATFORM_FEE_RATE_CARD_ONLINE = 0.05

function isCardOnline(cardCheckoutMode: string | null | undefined): boolean {
  return String(cardCheckoutMode || '').toLowerCase() === 'online'
}

/** Taxa aplicada ao crédito na carteira da plataforma (PIX ou cartão online centralizado). */
export function getPlatformWalletCreditFeeRate(
  paymentMethod: PaymentMethod | string | null | undefined,
  cardCheckoutMode?: string | null
): number | null {
  if (!paymentMethod) return null
  if (paymentMethod === PaymentMethod.PIX) return PLATFORM_FEE_RATE_PIX
  if (
    (paymentMethod === PaymentMethod.CREDIT_CARD || paymentMethod === PaymentMethod.DEBIT_CARD) &&
    isCardOnline(cardCheckoutMode)
  ) {
    return PLATFORM_FEE_RATE_CARD_ONLINE
  }
  return null
}

export function netAmountAfterPlatformFee(
  orderTotal: number,
  paymentMethod: PaymentMethod | string | null | undefined,
  cardCheckoutMode?: string | null
): number {
  const rate = getPlatformWalletCreditFeeRate(paymentMethod, cardCheckoutMode)
  if (rate == null) return 0
  const net = orderTotal * (1 - rate)
  return Math.round(net * 100) / 100
}

/**
 * Modo centralizado: crédito na carteira para PIX e para cartão **online** (dinheiro passa pela conta MP da plataforma).
 * Cartão na maquineta / modo próprio do lojista não credita aqui.
 */
export function shouldCreditTenantWalletForOrder(
  tenantPaymentMode: PaymentMode,
  paymentMethod: PaymentMethod | null | undefined,
  cardCheckoutMode?: string | null
): boolean {
  if (tenantPaymentMode !== PaymentMode.CENTRALIZED) return false
  if (paymentMethod === PaymentMethod.PIX) return true
  if (
    (paymentMethod === PaymentMethod.CREDIT_CARD || paymentMethod === PaymentMethod.DEBIT_CARD) &&
    isCardOnline(cardCheckoutMode)
  ) {
    return true
  }
  return false
}

/**
 * Credita o saldo do lojista quando o pagamento cai na plataforma (modo CENTRALIZED).
 * Idempotente: só incrementa uma vez por pedido (`platformWalletCreditedAt`).
 */
export async function creditTenantWalletForPlatformOrder(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      tenantId: true,
      total: true,
      paymentMethod: true,
      paymentStatus: true,
      platformWalletCreditedAt: true,
      cardCheckoutMode: true,
      tenant: { select: { paymentMode: true } },
    },
  })

  if (!order || order.paymentStatus !== 'paid') return
  if (
    !shouldCreditTenantWalletForOrder(
      order.tenant.paymentMode,
      order.paymentMethod,
      order.cardCheckoutMode
    )
  ) {
    return
  }
  if (order.platformWalletCreditedAt) return

  const net = netAmountAfterPlatformFee(order.total, order.paymentMethod, order.cardCheckoutMode)
  if (!(net > 0)) return

  await prisma.$transaction(async (tx) => {
    const marked = await tx.order.updateMany({
      where: {
        id: orderId,
        paymentStatus: 'paid',
        platformWalletCreditedAt: null,
      },
      data: { platformWalletCreditedAt: new Date() },
    })
    if (marked.count !== 1) return

    await tx.tenant.update({
      where: { id: order.tenantId },
      data: { balance: { increment: net } },
    })
  })
}
