import { PaymentMethod } from '@prisma/client'
import { extractIfoodOrderDetailsFromPayload } from '@/lib/ifood/order-context'
import { parseIfoodScheduleFromOrderDetails } from '@/lib/ifood/parse-scheduled'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) ? n : fallback
}

const IFOOD_METHOD_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  CREDIT: 'Crédito',
  DEBIT: 'Débito',
  PIX: 'PIX',
  MEAL_VOUCHER: 'Vale refeição',
  FOOD_VOUCHER: 'Vale alimentação',
  GIFT_CARD: 'Gift card',
  DIGITAL_WALLET: 'Carteira digital',
  OTHER: 'Outro',
}

export type IfoodBenefitDisplay = {
  amount: number
  target: string | null
  /** Rótulo amigável (ex.: Frete grátis, Desconto no carrinho). */
  targetLabel: string
  sponsors: string[]
  campaignName: string | null
}

const IFOOD_BENEFIT_TARGET_LABELS: Record<string, string> = {
  DELIVERY_FEE: 'Frete grátis',
  CART: 'Desconto no carrinho',
  ITEM: 'Desconto em item',
  PROGRESSIVE_DISCOUNT_ITEM: 'Desconto progressivo',
}

function ifoodBenefitTargetLabel(target: string | null): string {
  const key = (target ?? '').trim().toUpperCase()
  if (!key) return 'Cupom/benefício'
  return IFOOD_BENEFIT_TARGET_LABELS[key] ?? `Benefício (${key})`
}

function ifoodFulfillmentLabel(orderType: string | null): string | null {
  const upper = (orderType ?? '').trim().toUpperCase()
  if (upper === 'TAKEOUT' || upper === 'INDOOR') return 'Retirada no local'
  if (upper === 'DINE_IN') return 'Consumo no local'
  if (upper === 'DELIVERY') return 'Entrega'
  return null
}

export type IfoodOrderDisplayInfo = {
  paymentLines: string[]
  cardBrand: string | null
  changeFor: number | null
  prepaidAmount: number | null
  pendingAmount: number | null
  customerDocument: string | null
  documentType: string | null
  pickupCode: string | null
  /** Entrega, retirada ou consumo no local (orderType iFood). */
  fulfillmentLabel: string | null
  benefits: IfoodBenefitDisplay[]
  orderTiming: 'IMMEDIATE' | 'SCHEDULED' | null
  scheduleLabel: string | null
  preparationStartLabel: string | null
}

export type IfoodPaymentMapping = {
  paymentMethod: PaymentMethod
  paymentStatus: 'paid' | 'pending'
  cardCheckoutMode?: 'online' | 'terminal'
  changeFor?: number
  needsChange?: boolean
  paymentMethodDetails?: string
}

function mapIfoodMethodToPaymentMethod(method: string, type: string): PaymentMethod {
  const m = method.toUpperCase()
  const t = type.toUpperCase()
  if (m === 'CASH') return PaymentMethod.CASH
  if (m === 'DEBIT') return PaymentMethod.DEBIT_CARD
  if (m === 'CREDIT') return PaymentMethod.CREDIT_CARD
  if (m === 'PIX' || t === 'ONLINE') return PaymentMethod.ONLINE
  return PaymentMethod.ONLINE
}

/** Mapeia `payments` do pedido iFood para campos do Order no iDelivery. */
export function mapIfoodPaymentsToOrderFields(orderDetails: unknown): IfoodPaymentMapping {
  const r = asRecord(orderDetails)
  const payments = asRecord(r?.payments)
  const methods = Array.isArray(payments?.methods) ? payments!.methods : []
  const prepaid = num(payments?.prepaid, 0)
  const pending = num(payments?.pending, 0)

  let primaryMethod: PaymentMethod = PaymentMethod.ONLINE
  let cardBrand: string | null = null
  let changeFor: number | undefined
  let cardCheckoutMode: 'online' | 'terminal' | undefined
  const detailLines: Array<{ method: string; value: number; type: string; brand?: string }> = []

  for (const row of methods) {
    const m = asRecord(row)
    if (!m) continue
    const method = str(m.method).toUpperCase()
    const type = str(m.type).toUpperCase()
    const value = num(m.value, 0)
    const card = asRecord(m.card)
    const brand = str(card?.brand) || null
    const cash = asRecord(m.cash)
    const cf = num(cash?.changeFor, 0)

    detailLines.push({
      method,
      value,
      type,
      brand: brand ?? undefined,
    })

    if (value <= 0 && method !== 'CASH') continue

    if (pending > 0 && type === 'OFFLINE') {
      primaryMethod = mapIfoodMethodToPaymentMethod(method, type)
      if (method === 'CASH' && cf > 0) changeFor = cf
      if (method === 'CREDIT' || method === 'DEBIT') {
        cardBrand = brand
        cardCheckoutMode = 'terminal'
      }
    } else if (value >= prepaid || type === 'ONLINE') {
      primaryMethod = mapIfoodMethodToPaymentMethod(method, type)
      if (method === 'CREDIT' || method === 'DEBIT') {
        cardBrand = brand
        cardCheckoutMode = 'online'
      }
    }
  }

  const paymentStatus: 'paid' | 'pending' =
    pending <= 0.009 && (prepaid > 0 || methods.length === 0) ? 'paid' : 'pending'

  if (primaryMethod === PaymentMethod.CASH && changeFor != null && changeFor > 0) {
    return {
      paymentMethod: PaymentMethod.CASH,
      paymentStatus,
      changeFor,
      needsChange: true,
      paymentMethodDetails: JSON.stringify(detailLines),
    }
  }

  return {
    paymentMethod: primaryMethod,
    paymentStatus,
    ...(cardCheckoutMode ? { cardCheckoutMode } : {}),
    ...(cardBrand ? { paymentMethodDetails: JSON.stringify([...detailLines, { cardBrand }]) } : {}),
    ...(detailLines.length && !cardBrand ? { paymentMethodDetails: JSON.stringify(detailLines) } : {}),
  }
}

function formatBenefitSponsors(row: Record<string, unknown>): string[] {
  const sponsors = Array.isArray(row.sponsorshipValues) ? row.sponsorshipValues : []
  const out: string[] = []
  for (const s of sponsors) {
    const sr = asRecord(s)
    if (!sr) continue
    const name = str(sr.name) || 'Patrocínio'
    const value = num(sr.value, 0)
    const desc = str(sr.description)
    if (value > 0) {
      out.push(`${name}: ${formatCurrency(value)}${desc ? ` (${desc})` : ''}`)
    } else if (desc) {
      out.push(`${name}: ${desc}`)
    }
  }
  return out
}

/** Cupons/benefícios do pedido iFood (array `benefits` + fallback em `total.benefits`). */
export function parseIfoodBenefitsFromOrderDetails(orderDetails: unknown): IfoodBenefitDisplay[] {
  const r = asRecord(orderDetails)
  if (!r) return []

  const benefits: IfoodBenefitDisplay[] = []
  const benefitRows = Array.isArray(r.benefits) ? r.benefits : []
  for (const b of benefitRows) {
    const br = asRecord(b)
    if (!br) continue
    const amount = num(br.value, 0)
    if (amount <= 0) continue
    const target = str(br.target) || null
    const campaign = asRecord(br.campaign)
    benefits.push({
      amount,
      target,
      targetLabel: ifoodBenefitTargetLabel(target),
      sponsors: formatBenefitSponsors(br),
      campaignName: str(campaign?.name) || null,
    })
  }

  if (benefits.length === 0) {
    const totalBlock = asRecord(r.total)
    const totalBenefits = num(totalBlock?.benefits, 0)
    if (totalBenefits > 0) {
      const deliveryFee = num(totalBlock?.deliveryFee, 0)
      const target =
        deliveryFee > 0 && Math.abs(totalBenefits - deliveryFee) < 0.02 ? 'DELIVERY_FEE' : null
      benefits.push({
        amount: totalBenefits,
        target,
        targetLabel: ifoodBenefitTargetLabel(target),
        sponsors: [],
        campaignName: null,
      })
    }
  }

  return benefits
}

/** Linhas de cupom para notas do pedido / impressão. */
export function formatIfoodBenefitLinesForNotes(orderDetails: unknown): string[] {
  return parseIfoodBenefitsFromOrderDetails(orderDetails).map((b) => {
    const parts = [`${b.targetLabel}: ${formatCurrency(b.amount)}`]
    if (b.campaignName) parts.push(`campanha ${b.campaignName}`)
    if (b.sponsors.length) parts.push(`(${b.sponsors.join('; ')})`)
    return parts.join(' · ')
  })
}

/** Dados para exibir no PDV (pagamento, cupom, documento, coleta). */
export function parseIfoodOrderDisplayInfo(orderDetails: unknown): IfoodOrderDisplayInfo | null {
  const r = asRecord(orderDetails)
  if (!r) return null

  const payments = asRecord(r.payments)
  const paymentLines: string[] = []
  const methods = Array.isArray(payments?.methods) ? payments!.methods : []

  for (const row of methods) {
    const m = asRecord(row)
    if (!m) continue
    const method = str(m.method).toUpperCase()
    const type = str(m.type).toUpperCase()
    const value = num(m.value, 0)
    const label = IFOOD_METHOD_LABELS[method] || method || 'Pagamento'
    const card = asRecord(m.card)
    const brand = str(card?.brand)
    const cash = asRecord(m.cash)
    const changeFor = num(cash?.changeFor, 0)
    const wallet = asRecord(m.wallet)
    const walletName = str(wallet?.name)

    let line = `${label}: ${formatCurrency(value)}`
    if (type === 'ONLINE') line += ' (pago no app)'
    else if (type === 'OFFLINE') line += ' (cobrar na entrega)'
    if (brand) line += ` · ${brand}`
    if (walletName) line += ` · ${walletName}`
    if (changeFor > 0) line += ` · troco para ${formatCurrency(changeFor)}`
    paymentLines.push(line)
  }

  const prepaid = num(payments?.prepaid, NaN)
  const pending = num(payments?.pending, NaN)

  let cardBrand: string | null = null
  let changeFor: number | null = null
  for (const row of methods) {
    const m = asRecord(row)
    if (!m) continue
    const brand = str(asRecord(m.card)?.brand)
    if (brand && !cardBrand) cardBrand = brand
    const cf = num(asRecord(m.cash)?.changeFor, 0)
    if (cf > 0) changeFor = cf
  }

  const customer = asRecord(r.customer)
  const documentNumber = str(customer?.documentNumber) || null
  const documentType = str(customer?.documentType) || null

  const delivery = asRecord(r.delivery)
  const takeout = asRecord(r.takeout)
  const pickupCode =
    str(delivery?.pickupCode) ||
    str(takeout?.pickupCode) ||
    str(takeout?.code) ||
    str(r.pickupCode) ||
    null

  const benefits = parseIfoodBenefitsFromOrderDetails(r)

  const schedule = parseIfoodScheduleFromOrderDetails(r)
  const fulfillmentLabel = ifoodFulfillmentLabel(str(r.orderType) || null)

  return {
    paymentLines,
    cardBrand,
    changeFor,
    prepaidAmount: Number.isFinite(prepaid) ? prepaid : null,
    pendingAmount: Number.isFinite(pending) ? pending : null,
    customerDocument: documentNumber,
    documentType,
    pickupCode,
    fulfillmentLabel,
    benefits,
    orderTiming: schedule.orderTiming,
    scheduleLabel: schedule.scheduleLabel,
    preparationStartLabel: schedule.preparationStartDateTime
      ? formatDateTime(schedule.preparationStartDateTime)
      : null,
  }
}

export function parseIfoodOrderDisplayFromExternalPayload(
  externalPayload: unknown
): IfoodOrderDisplayInfo | null {
  const details = extractIfoodOrderDetailsFromPayload(externalPayload)
  if (!details) return null
  return parseIfoodOrderDisplayInfo(details)
}
