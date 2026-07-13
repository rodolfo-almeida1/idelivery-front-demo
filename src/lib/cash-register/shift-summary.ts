import type { PrismaClient } from '@prisma/client'
import { isPresencialComandaMirrorOrder } from '@/lib/cash-register/presencial-order'
import {
  paymentRowsFromComanda,
  paymentRowsFromOrder,
  roundMoney,
  type CashRegisterPaymentMethod,
  type PaymentDetailRow,
} from '@/lib/cash-register/payment-details'

export type PaymentMethodTotals = Record<CashRegisterPaymentMethod, number>

export type CashShiftSummary = {
  comandasCount: number
  ordersCount: number
  salesTotal: number
  byMethod: PaymentMethodTotals
  openingCash: number
  suppliesTotal: number
  withdrawalsTotal: number
  expectedCash: number
  cashFromSales: number
}

const EMPTY_BY_METHOD = (): PaymentMethodTotals => ({
  CASH: 0,
  CREDIT_CARD: 0,
  DEBIT_CARD: 0,
  PIX: 0,
  ONLINE: 0,
})

function addRows(totals: PaymentMethodTotals, rows: PaymentDetailRow[]) {
  for (const row of rows) {
    totals[row.method] = roundMoney(totals[row.method] + row.amount)
  }
}

export async function buildCashShiftSummary(
  prisma: PrismaClient,
  shiftId: string
): Promise<CashShiftSummary> {
  const shift = await prisma.cashShift.findUnique({
    where: { id: shiftId },
    include: {
      movements: true,
      comandas: {
        where: { status: 'CLOSED' },
        select: {
          total: true,
          paymentMethod: true,
          paymentMethodDetails: true,
        },
      },
      orders: {
        where: { status: { not: 'CANCELLED' } },
        select: {
          total: true,
          paymentMethod: true,
          externalOrderId: true,
        },
      },
    },
  })

  if (!shift) {
    throw new Error('SHIFT_NOT_FOUND')
  }

  const byMethod = EMPTY_BY_METHOD()
  let salesTotal = 0

  for (const c of shift.comandas) {
    const rows = paymentRowsFromComanda(c)
    addRows(byMethod, rows)
    salesTotal = roundMoney(salesTotal + c.total)
  }

  // Pedidos `presencial:{comandaId}` duplicam comandas fechadas no turno — não somar de novo.
  for (const o of shift.orders) {
    if (isPresencialComandaMirrorOrder(o.externalOrderId)) continue
    const rows = paymentRowsFromOrder(o)
    addRows(byMethod, rows)
    salesTotal = roundMoney(salesTotal + o.total)
  }

  const suppliesTotal = roundMoney(
    shift.movements
      .filter((m) => m.type === 'SUPPLY')
      .reduce((s, m) => s + m.amount, 0)
  )
  const withdrawalsTotal = roundMoney(
    shift.movements
      .filter((m) => m.type === 'WITHDRAWAL')
      .reduce((s, m) => s + m.amount, 0)
  )

  const cashFromSales = byMethod.CASH
  const expectedCash = roundMoney(
    shift.openingCash + cashFromSales + suppliesTotal - withdrawalsTotal
  )

  const ordersCount = shift.orders.filter(
    (o) => !isPresencialComandaMirrorOrder(o.externalOrderId)
  ).length

  return {
    comandasCount: shift.comandas.length,
    ordersCount,
    salesTotal,
    byMethod,
    openingCash: shift.openingCash,
    suppliesTotal,
    withdrawalsTotal,
    expectedCash,
    cashFromSales,
  }
}
