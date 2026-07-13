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

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

export type IfoodLineModifier = { name: string; price: number }

export type IfoodExtractedOrderItem = {
  name: string
  quantity: number
  unitPrice: number
  totalPrice: number
  customerNotes?: string
  variants: IfoodLineModifier[]
  extras: IfoodLineModifier[]
}

function resolveItemName(ir: Record<string, unknown>, index: number): string {
  const product = asRecord(ir.product)
  const candidates = [
    ir.name,
    ir.description,
    ir.skuName,
    product?.name,
    ir.externalCode,
    ir.ean,
  ]
  for (const c of candidates) {
    const s = str(c)
    if (s && !/^item$/i.test(s)) return s
  }
  return `Item ${index + 1}`
}

function collectModifiers(
  options: unknown,
  variants: IfoodLineModifier[],
  extras: IfoodLineModifier[]
) {
  if (!Array.isArray(options)) return

  for (const optRow of options) {
    const opt = asRecord(optRow)
    if (!opt) continue
    const optName = str(opt.name) || 'Complemento'
    const groupName = str(opt.groupName)
    const quantity = Math.max(1, Math.floor(num(opt.quantity, 1)))
    const lineTotal = num(opt.totalPrice ?? opt.total_price, 0)
    const price =
      lineTotal > 0
        ? roundMoney(lineTotal / quantity)
        : roundMoney(num(opt.unitPrice ?? opt.unit_price ?? opt.price, 0))

    const label = groupName ? `${groupName}: ${optName}` : optName
    const row = { name: label, price: Math.max(0, price) }

    if (groupName) extras.push(row)
    else variants.push(row)

    const customizations = opt.customization ?? opt.customizations
    if (Array.isArray(customizations)) {
      for (const custRow of customizations) {
        const cust = asRecord(custRow)
        if (!cust) continue
        const custName = str(cust.name) || 'Customização'
        const custQty = Math.max(1, Math.floor(num(cust.quantity, 1)))
        const custTotal = num(cust.totalPrice ?? cust.total_price, 0)
        const custPrice =
          custTotal > 0
            ? roundMoney(custTotal / custQty)
            : roundMoney(num(cust.unitPrice ?? cust.unit_price ?? cust.price, 0))
        extras.push({
          name: `${label} › ${custName}`,
          price: Math.max(0, custPrice),
        })
      }
    }
  }
}

/**
 * Um item raiz por linha do pedido iFood, com complementos em variants/extras (não linhas duplicadas).
 */
export function extractIfoodOrderItems(rawItems: unknown): IfoodExtractedOrderItem[] {
  const out: IfoodExtractedOrderItem[] = []
  if (!Array.isArray(rawItems)) return out

  rawItems.forEach((row, index) => {
    const ir = asRecord(row)
    if (!ir) return

    const name = resolveItemName(ir, index)
    const quantity = Math.max(1, Math.floor(num(ir.quantity, 1)))
    const customerNotes = str(ir.observations ?? ir.observation ?? ir.notes) || undefined

    const variants: IfoodLineModifier[] = []
    const extras: IfoodLineModifier[] = []
    collectModifiers(ir.options, variants, extras)

    const lineTotal = num(ir.totalPrice ?? ir.total_price, 0)
    const basePrice = num(ir.price ?? ir.subtotal, 0)
    const modifiersTotal = [...variants, ...extras].reduce((s, m) => s + m.price, 0)

    let totalPrice = lineTotal
    if (totalPrice <= 0 && basePrice > 0) {
      totalPrice = roundMoney(basePrice + modifiersTotal * quantity)
    }
    if (totalPrice <= 0) {
      totalPrice = roundMoney(Math.max(0, num(ir.unitPrice ?? ir.unit_price, 0)) * quantity)
    }

    let unitPrice =
      basePrice > 0 && quantity > 0
        ? roundMoney(basePrice / quantity)
        : roundMoney((totalPrice - modifiersTotal * quantity) / quantity)

    if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = 0
    if (totalPrice <= 0 && unitPrice > 0) {
      totalPrice = roundMoney(unitPrice * quantity + modifiersTotal * quantity)
    }

    out.push({
      name,
      quantity,
      unitPrice,
      totalPrice: Math.max(0, totalPrice),
      customerNotes,
      variants,
      extras,
    })
  })

  return out
}
