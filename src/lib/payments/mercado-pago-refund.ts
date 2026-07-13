import { PaymentMethod } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { resolveMercadoPagoCredentials } from '@/lib/payments/mercado-pago'
import {
  netAmountAfterPlatformFee,
  shouldCreditTenantWalletForOrder,
} from '@/lib/payments/platform-wallet'

export type MercadoPagoRefundApiResult = {
  attempted: boolean
  ok?: boolean
  error?: string
}

/** Último payment id registrado nas notas ([MP PIX] ou [MP CARD]). */
export function extractMercadoPagoPaymentIdFromOrderNotes(
  internalNotes: string | null | undefined
): string | null {
  const n = internalNotes || ''
  let last: string | null = null
  const re = /\[MP (?:PIX|CARD)\]\s*payment=(\d+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(n)) !== null) {
    last = m[1] ?? null
  }
  return last
}

export function orderNotesIndicateMercadoPagoRefundDone(
  internalNotes: string | null | undefined
): boolean {
  return /\[MP REFUND\]\s*refund=\d+/.test(internalNotes || '')
}

export function orderEligibleForMercadoPagoRefundOnCancel(order: {
  paymentStatus: string | null | undefined
  paymentMethod: string | null | undefined
  cardCheckoutMode: string | null | undefined
}): boolean {
  if (String(order.paymentStatus || '').toLowerCase() !== 'paid') return false
  const pm = order.paymentMethod
  if (pm === PaymentMethod.PIX) return true
  if (
    (pm === PaymentMethod.CREDIT_CARD || pm === PaymentMethod.DEBIT_CARD) &&
    String(order.cardCheckoutMode || '').toLowerCase() === 'online'
  ) {
    return true
  }
  return false
}

export async function createMercadoPagoFullRefund(params: {
  accessToken: string
  paymentId: string
  idempotencyKey: string
}): Promise<{ id: string | number }> {
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${params.paymentId}/refunds`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': params.idempotencyKey,
    },
    body: JSON.stringify({}),
    cache: 'no-store',
  })

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const msg =
      typeof json.message === 'string'
        ? json.message
        : Array.isArray(json.cause) && json.cause[0] && typeof (json.cause[0] as { description?: string }).description === 'string'
          ? String((json.cause[0] as { description: string }).description)
          : `HTTP ${res.status}`
    throw new Error(msg.slice(0, 400))
  }

  const id = json.id
  if (typeof id !== 'string' && typeof id !== 'number') {
    throw new Error('Resposta de estorno sem id.')
  }
  return { id }
}

async function reversePlatformWalletIfCredited(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      tenantId: true,
      total: true,
      paymentMethod: true,
      cardCheckoutMode: true,
      platformWalletCreditedAt: true,
      internalNotes: true,
      tenant: { select: { paymentMode: true } },
    },
  })
  if (!order?.platformWalletCreditedAt) return
  if (
    !shouldCreditTenantWalletForOrder(
      order.tenant.paymentMode,
      order.paymentMethod,
      order.cardCheckoutMode
    )
  ) {
    return
  }
  const notes = order.internalNotes || ''
  if (notes.includes('[WALLET] reversed for refund')) return

  const net = netAmountAfterPlatformFee(order.total, order.paymentMethod, order.cardCheckoutMode)
  if (!(net > 0)) return

  await prisma.$transaction(async (tx) => {
    await tx.tenant.update({
      where: { id: order.tenantId },
      data: { balance: { decrement: net } },
    })
    const line = `[WALLET] reversed for refund net=${net}`
    await tx.order.update({
      where: { id: orderId },
      data: {
        internalNotes: [notes, line].filter(Boolean).join('\n').slice(0, 4000),
      },
    })
  })
}

/**
 * Estorno integral no Mercado Pago quando o lojista cancela pedido já pago (PIX ou cartão online).
 * Idempotente: não repete se já existir `[MP REFUND] refund=` nas notas.
 */
export async function tryMercadoPagoRefundWhenOrderCancelled(
  orderId: string
): Promise<MercadoPagoRefundApiResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      tenantId: true,
      internalNotes: true,
      paymentStatus: true,
      paymentMethod: true,
      cardCheckoutMode: true,
    },
  })

  if (!order) return { attempted: false }
  if (!orderEligibleForMercadoPagoRefundOnCancel(order)) return { attempted: false }
  if (orderNotesIndicateMercadoPagoRefundDone(order.internalNotes)) return { attempted: false }

  const paymentId = extractMercadoPagoPaymentIdFromOrderNotes(order.internalNotes)
  if (!paymentId) {
    return {
      attempted: true,
      ok: false,
      error: 'ID do pagamento Mercado Pago não encontrado nas notas do pedido.',
    }
  }

  const cred = await resolveMercadoPagoCredentials(order.tenantId)
  if (!cred.ok) {
    return { attempted: true, ok: false, error: cred.error }
  }

  const idempotencyKey = `order-refund-${orderId}-${paymentId}`.slice(0, 255)

  try {
    const refund = await createMercadoPagoFullRefund({
      accessToken: cred.data.accessToken,
      paymentId,
      idempotencyKey,
    })

    const noteLine = `[MP REFUND] refund=${String(refund.id)} payment=${paymentId}`
    const mergedNotes = [order.internalNotes || '', noteLine].filter(Boolean).join('\n').slice(0, 4000)

    await prisma.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: 'refunded',
        internalNotes: mergedNotes,
      },
    })

    await reversePlatformWalletIfCredited(orderId).catch((e) =>
      console.warn('[MP refund] reversão carteira plataforma:', e)
    )

    return { attempted: true, ok: true }
  } catch (e) {
    const err = e instanceof Error ? e.message : String(e)
    const failLine = `[MP REFUND] failed payment=${paymentId} err=${err.slice(0, 350)}`
    const mergedNotes = [order.internalNotes || '', failLine].filter(Boolean).join('\n').slice(0, 4000)
    await prisma.order.update({
      where: { id: orderId },
      data: { internalNotes: mergedNotes },
    })
    console.warn('[MP refund] falha:', err)
    return { attempted: true, ok: false, error: err.slice(0, 500) }
  }
}
