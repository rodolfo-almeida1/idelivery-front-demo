/** Desconto no catálogo (editor estilo Brendi): percentual ou valor fixo (R$). */

export type CatalogDiscountType = 'PERCENTAGE' | 'FIXED'

export type CatalogDiscountFields = {
  discountPercent?: number | null
  catalogDiscountType?: string | null
  discountFixedAmount?: number | null
  comparePrice?: number | null
}

export function roundCatalogMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function normalizeCatalogDiscountType(
  fields: CatalogDiscountFields
): CatalogDiscountType | null {
  const raw = fields.catalogDiscountType?.toUpperCase()
  if (raw === 'FIXED' || raw === 'PERCENTAGE') return raw
  const fixed = fields.discountFixedAmount
  if (fixed != null && Number.isFinite(fixed) && fixed > 0) return 'FIXED'
  if (hasActivePercentDiscount(fields.discountPercent)) return 'PERCENTAGE'
  return null
}

export function hasActivePercentDiscount(discountPercent: number | null | undefined): boolean {
  return (
    discountPercent != null &&
    Number.isFinite(discountPercent) &&
    discountPercent > 0 &&
    discountPercent < 100
  )
}

export function hasActiveFixedDiscount(discountFixedAmount: number | null | undefined): boolean {
  return discountFixedAmount != null && Number.isFinite(discountFixedAmount) && discountFixedAmount > 0
}

export function hasActiveCatalogDiscount(
  input: number | null | undefined | CatalogDiscountFields
): boolean {
  if (input == null) return false
  if (typeof input === 'number') return hasActivePercentDiscount(input)
  const type = normalizeCatalogDiscountType(input)
  if (type === 'FIXED') return hasActiveFixedDiscount(input.discountFixedAmount)
  if (type === 'PERCENTAGE') return hasActivePercentDiscount(input.discountPercent)
  return false
}

/** Preço de venda a partir do preço de tabela e % de desconto. */
export function salePriceFromList(listPrice: number, discountPercent: number): number {
  const pct = Math.min(99.99, Math.max(0, discountPercent))
  return roundCatalogMoney(listPrice * (1 - pct / 100))
}

/** Preço de tabela (de) a partir do preço de venda gravado e % de desconto. */
export function listPriceFromSale(salePrice: number, discountPercent: number): number {
  const pct = Math.min(99.99, Math.max(0, discountPercent))
  const factor = 1 - pct / 100
  if (factor <= 0.0001) return salePrice
  return roundCatalogMoney(salePrice / factor)
}

/** Preço de tabela a partir do preço promocional e desconto fixo em R$. */
export function listPriceFromFixedSale(salePrice: number, discountFixedAmount: number): number {
  return roundCatalogMoney(salePrice + discountFixedAmount)
}

/** Preço promocional a partir do preço de tabela e desconto fixo em R$. */
export function salePriceFromFixedList(listPrice: number, discountFixedAmount: number): number {
  return roundCatalogMoney(Math.max(0, listPrice - discountFixedAmount))
}

/** Preço "de" exibido no cardápio. */
export function getCatalogCompareListPrice(
  salePrice: number,
  discount: number | null | undefined | CatalogDiscountFields
): number | null {
  if (typeof discount === 'number' || discount == null) {
    if (!hasActivePercentDiscount(discount)) return null
    const list = listPriceFromSale(salePrice, discount as number)
    return list > salePrice + 0.009 ? list : null
  }

  const type = normalizeCatalogDiscountType(discount)
  if (type === 'FIXED') {
    const fixed = Number(discount.discountFixedAmount)
    if (!hasActiveFixedDiscount(fixed)) return null
    const fromCompare =
      discount.comparePrice != null && discount.comparePrice > salePrice + 0.009
        ? roundCatalogMoney(discount.comparePrice)
        : null
    const list = fromCompare ?? listPriceFromFixedSale(salePrice, fixed)
    return list > salePrice + 0.009 ? list : null
  }

  if (!hasActivePercentDiscount(discount.discountPercent)) return null
  const list = listPriceFromSale(salePrice, discount.discountPercent as number)
  return list > salePrice + 0.009 ? list : null
}

export function loadProductDiscountEditorState(product: {
  price: number
  discountPercent?: number | null
  catalogDiscountType?: string | null
  discountFixedAmount?: number | null
  comparePrice?: number | null
}): {
  discountEnabled: boolean
  discountType: CatalogDiscountType
  discountPercent: string
  discountFixedAmount: string
  listPrice: number
} {
  const type = normalizeCatalogDiscountType(product)
  if (type === 'FIXED') {
    const fixed = Number(product.discountFixedAmount)
    const list =
      product.comparePrice != null && product.comparePrice > product.price
        ? roundCatalogMoney(product.comparePrice)
        : listPriceFromFixedSale(Number(product.price), fixed)
    return {
      discountEnabled: true,
      discountType: 'FIXED',
      discountPercent: '',
      discountFixedAmount: formatDiscountFixedInput(fixed),
      listPrice: list,
    }
  }
  if (hasActivePercentDiscount(product.discountPercent)) {
    const pct = Number(product.discountPercent)
    return {
      discountEnabled: true,
      discountType: 'PERCENTAGE',
      discountPercent: String(Math.round(pct)),
      discountFixedAmount: '',
      listPrice: listPriceFromSale(Number(product.price), pct),
    }
  }
  return {
    discountEnabled: false,
    discountType: 'PERCENTAGE',
    discountPercent: '',
    discountFixedAmount: '',
    listPrice: Number(product.price),
  }
}

function parseDiscountValueRaw(raw: string): number {
  return parseFloat(raw.replace(',', '.')) || 0
}

function formatDiscountFixedInput(value: number): string {
  const n = roundCatalogMoney(value)
  return n.toFixed(2).replace('.', ',')
}

export function resolveProductDiscountSave(
  listPrice: number,
  discountEnabled: boolean,
  discountType: CatalogDiscountType,
  valueRaw: string
): {
  price: number
  discountPercent: number | null
  catalogDiscountType: CatalogDiscountType | null
  discountFixedAmount: number | null
  comparePrice: number | null
} {
  const empty = {
    price: listPrice,
    discountPercent: null,
    catalogDiscountType: null,
    discountFixedAmount: null,
    comparePrice: null,
  }
  if (!discountEnabled || !Number.isFinite(listPrice) || listPrice < 0) return empty

  if (discountType === 'FIXED') {
    const fixed = roundCatalogMoney(parseDiscountValueRaw(valueRaw))
    if (fixed <= 0 || fixed >= listPrice) return empty
    const sale = salePriceFromFixedList(listPrice, fixed)
    return {
      price: sale,
      discountPercent: null,
      catalogDiscountType: 'FIXED',
      discountFixedAmount: fixed,
      comparePrice: listPrice,
    }
  }

  const pct = Math.min(99, Math.max(0, parseDiscountValueRaw(valueRaw)))
  if (pct <= 0) return empty
  return {
    price: salePriceFromList(listPrice, pct),
    discountPercent: pct,
    catalogDiscountType: 'PERCENTAGE',
    discountFixedAmount: null,
    comparePrice: null,
  }
}
