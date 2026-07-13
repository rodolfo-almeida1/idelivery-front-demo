export const CASH_REGISTER_PAYMENT_METHODS = [
  'CASH',
  'CREDIT_CARD',
  'DEBIT_CARD',
  'PIX',
  'ONLINE',
] as const

export type CashRegisterPaymentMethod = (typeof CASH_REGISTER_PAYMENT_METHODS)[number]

export type PaymentDetailRow = {
  method: CashRegisterPaymentMethod
  amount: number
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function parsePaymentDetails(raw: unknown): PaymentDetailRow[] | null {
  if (!Array.isArray(raw)) return null
  if (raw.length < 1 || raw.length > 5) return null
  const details: PaymentDetailRow[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') return null
    const r = row as Record<string, unknown>
    const method = r.method
    const amount = Number(r.amount)
    if (!CASH_REGISTER_PAYMENT_METHODS.includes(method as CashRegisterPaymentMethod)) return null
    if (!Number.isFinite(amount) || amount <= 0) return null
    details.push({
      method: method as CashRegisterPaymentMethod,
      amount: roundMoney(amount),
    })
  }
  return details
}

export function parsePaymentDetailsFromJson(
  json: string | null | undefined
): PaymentDetailRow[] | null {
  if (!json) return null
  try {
    return parsePaymentDetails(JSON.parse(json))
  } catch {
    return null
  }
}

/** Extrai linhas de pagamento de comanda ou pedido. */
export function paymentRowsFromComanda(input: {
  paymentMethod: string | null
  paymentMethodDetails: string | null
  total: number
}): PaymentDetailRow[] {
  const parsed = parsePaymentDetailsFromJson(input.paymentMethodDetails)
  if (parsed?.length) return parsed
  if (input.paymentMethod && CASH_REGISTER_PAYMENT_METHODS.includes(input.paymentMethod as CashRegisterPaymentMethod)) {
    return [{ method: input.paymentMethod as CashRegisterPaymentMethod, amount: roundMoney(input.total) }]
  }
  return []
}

export function paymentRowsFromOrder(input: {
  paymentMethod: string | null
  total: number
}): PaymentDetailRow[] {
  if (input.paymentMethod && CASH_REGISTER_PAYMENT_METHODS.includes(input.paymentMethod as CashRegisterPaymentMethod)) {
    return [{ method: input.paymentMethod as CashRegisterPaymentMethod, amount: roundMoney(input.total) }]
  }
  return []
}
