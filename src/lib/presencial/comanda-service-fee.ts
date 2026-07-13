import { roundMoney } from '@/lib/cash-register/payment-details'

export function normalizeServiceFeePct(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(30, Math.round(n * 100) / 100)
}

export function computeComandaTotals(input: {
  subtotal: number
  discount: number
  serviceFeePct?: number | null
}): {
  afterDiscount: number
  serviceFeeAmt: number
  total: number
} {
  const subtotal = roundMoney(Math.max(0, input.subtotal))
  const discount = roundMoney(Math.max(0, input.discount))
  const afterDiscount = roundMoney(Math.max(0, subtotal - discount))
  const pct = normalizeServiceFeePct(input.serviceFeePct)
  const serviceFeeAmt =
    pct != null ? roundMoney(afterDiscount * (pct / 100)) : 0
  const total = roundMoney(afterDiscount + serviceFeeAmt)
  return { afterDiscount, serviceFeeAmt, total }
}
