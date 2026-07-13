import { CustomerCashbackTransactionType, OrderStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

const MAX_CASHBACK_PERCENT = 50

export function normalizeCashbackPhone(phone: string | null | undefined): string {
  return normalizeDigits(String(phone || ''))
}

export function sanitizeCashbackPercent(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(MAX_CASHBACK_PERCENT, Math.round(n * 100) / 100))
}

export function sanitizeCashbackMoney(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.round(n * 100) / 100)
}

export function sanitizeCashbackExpirationDays(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(3650, n)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export async function getCashbackBalanceByPhone(tenantId: string, phone: string): Promise<number> {
  const normalized = normalizeCashbackPhone(phone)
  if (normalized.length < 8) return 0
  const agg = await prisma.customerCashbackTransaction.aggregate({
    where: { tenantId, phone: normalized },
    _sum: { amount: true },
  })
  return roundMoney(agg._sum.amount || 0)
}

/**
 * Credita cashback uma vez por pedido, quando a compra vira entregue.
 * Base: subtotal - desconto, sem taxa de entrega.
 */
export async function creditCashbackForDeliveredOrder(orderId: string): Promise<{
  credited: boolean
  amount?: number
  reason?: string
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      tenantId: true,
      subtotal: true,
      discount: true,
      customerPhone: true,
      tenant: {
        select: {
          cashbackEnabled: true,
          cashbackPercent: true,
          cashbackMinOrderValue: true,
          cashbackExpiresInDays: true,
        },
      },
    },
  })

  if (!order) return { credited: false, reason: 'order_not_found' }
  if (order.status !== OrderStatus.DELIVERED) return { credited: false, reason: 'not_delivered' }
  if (!order.tenant.cashbackEnabled) return { credited: false, reason: 'disabled' }

  const percent = sanitizeCashbackPercent(order.tenant.cashbackPercent)
  if (percent <= 0) return { credited: false, reason: 'zero_percent' }

  const phone = normalizeCashbackPhone(order.customerPhone)
  if (phone.length < 10) return { credited: false, reason: 'invalid_phone' }

  const eligibleAmount = roundMoney(Math.max(0, Number(order.subtotal || 0) - Number(order.discount || 0)))
  const minOrderValue = sanitizeCashbackMoney(order.tenant.cashbackMinOrderValue)
  if (eligibleAmount <= 0 || eligibleAmount < minOrderValue) {
    return { credited: false, reason: 'below_min_order_value' }
  }

  const cashbackAmount = roundMoney((eligibleAmount * percent) / 100)
  if (cashbackAmount <= 0) return { credited: false, reason: 'zero_amount' }

  const expiresInDays = sanitizeCashbackExpirationDays(order.tenant.cashbackExpiresInDays)
  const expiresAt = expiresInDays ? addDays(new Date(), expiresInDays) : null

  try {
    await prisma.customerCashbackTransaction.create({
      data: {
        tenantId: order.tenantId,
        phone,
        amount: cashbackAmount,
        type: CustomerCashbackTransactionType.EARNED,
        description: `Cashback do pedido #${order.orderNumber}`,
        orderId: order.id,
        expiresAt,
      },
    })
    return { credited: true, amount: cashbackAmount }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { credited: false, reason: 'already_credited' }
    }
    throw e
  }
}

/** Estorna cashback ganho na entrega e/ou valor usado neste pedido. */
export async function reverseCashbackForCancelledOrder(orderId: string): Promise<{ reversed: boolean }> {
  const existingAdjustment = await prisma.customerCashbackTransaction.findFirst({
    where: {
      orderId,
      type: CustomerCashbackTransactionType.ADJUSTED,
    },
    select: { id: true },
  })
  if (existingAdjustment) return { reversed: false }

  const orderTransactions = await prisma.customerCashbackTransaction.findMany({
    where: {
      orderId,
      type: { in: [CustomerCashbackTransactionType.EARNED, CustomerCashbackTransactionType.REDEEMED] },
    },
    select: { tenantId: true, phone: true, amount: true },
  })
  if (!orderTransactions.length) return { reversed: false }

  const netAmount = roundMoney(orderTransactions.reduce((sum, row) => sum + row.amount, 0))
  if (netAmount === 0) return { reversed: false }
  const first = orderTransactions[0]!

  try {
    await prisma.customerCashbackTransaction.create({
      data: {
        tenantId: first.tenantId,
        phone: first.phone,
        amount: -netAmount,
        type: CustomerCashbackTransactionType.ADJUSTED,
        description: 'Ajuste de cashback por cancelamento do pedido',
        orderId,
      },
    })
    return { reversed: true }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { reversed: false }
    }
    throw e
  }
}
