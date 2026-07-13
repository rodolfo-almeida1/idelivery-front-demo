import type { ComandaPayment, PaymentMethod } from '@prisma/client'

import { roundMoney } from '@/lib/cash-register/payment-details'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'

export type ComandaTotalsInput = {
  subtotal: number
  discount: number
  serviceFeePct?: number | null
  items?: { totalPrice: number }[]
}

export type ComandaPaymentRow = {
  id: string
  amount: number
  method: PaymentMethod
  notes: string | null
  receivedByName: string | null
  createdAt: string
}

export function sumComandaPayments(payments: { amount: number }[]): number {
  return roundMoney(payments.reduce((s, p) => s + p.amount, 0))
}

export function computeBalanceDue(total: number, amountPaid: number): number {
  return roundMoney(Math.max(0, total - amountPaid))
}

export function mapComandaPaymentRow(p: ComandaPayment): ComandaPaymentRow {
  return {
    id: p.id,
    amount: p.amount,
    method: p.paymentMethod,
    notes: p.notes,
    receivedByName: p.receivedByName,
    createdAt: p.createdAt.toISOString(),
  }
}

export function enrichComandaBilling<T extends ComandaTotalsInput & { payments?: ComandaPayment[] }>(
  comanda: T,
  payments: ComandaPayment[],
): T & {
  payments: ComandaPaymentRow[]
  amountPaid: number
  balanceDue: number
  serviceFeeAmt: number
  total: number
  subtotal: number
} {
  const subtotal =
    comanda.subtotal ??
    roundMoney((comanda.items ?? []).reduce((s, i) => s + i.totalPrice, 0))
  const totals = computeComandaTotals({
    subtotal,
    discount: comanda.discount,
    serviceFeePct: comanda.serviceFeePct,
  })
  const rows = payments.map(mapComandaPaymentRow)
  const amountPaid = sumComandaPayments(payments)
  const balanceDue = computeBalanceDue(totals.total, amountPaid)
  return {
    ...comanda,
    subtotal,
    discount: comanda.discount,
    serviceFeeAmt: totals.serviceFeeAmt,
    total: totals.total,
    payments: rows,
    amountPaid,
    balanceDue,
  }
}
