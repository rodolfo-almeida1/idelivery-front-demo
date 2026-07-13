import { formatCurrency } from '@/lib/utils/format'

export type MenuProductPriceInput = {
  price: number
  comparePrice?: number | null
  isBuildYourOwn?: boolean
  buildYourOwnBasePrice?: number | null
  variants?: Array<{ price: number }>
}

/**
 * Fonte única do preço base (lista + modal + checkout).
 * "Monte do seu jeito": usa `price` quando > 0; só cai em `buildYourOwnBasePrice` se price ≈ 0.
 * Assim, ao alterar o preço no editor, lista e modal ficam iguais.
 */
export function resolveProductBasePrice(product: MenuProductPriceInput): number {
  const price = Number(product.price)
  if (
    product.isBuildYourOwn &&
    (!Number.isFinite(price) || price < 0.01) &&
    product.buildYourOwnBasePrice != null
  ) {
    const base = Number(product.buildYourOwnBasePrice)
    return Number.isFinite(base) ? base : price || 0
  }
  return Number.isFinite(price) ? price : 0
}

function getBasePrice(product: MenuProductPriceInput): number {
  return resolveProductBasePrice(product)
}

export type MenuProductCardPrice = {
  hidden: boolean
  hint?: string
  prefixFrom: boolean
  amount: number | null
}

/** Preço exibido no card da listagem do cardápio. */
export function getMenuProductCardPrice(
  product: MenuProductPriceInput,
  hideZeroPrices: boolean
): MenuProductCardPrice {
  const base = getBasePrice(product)
  const variants = product.variants ?? []

  if (product.isBuildYourOwn && base < 0.01) {
    return { hidden: false, hint: 'Monte', prefixFrom: false, amount: null }
  }

  if (variants.length > 0) {
    const totals = variants.map((v) => base + Number(v.price || 0))
    const minTotal = Math.min(...totals)
    if (hideZeroPrices && minTotal < 0.01) {
      return { hidden: true, hint: 'Escolha o tamanho', prefixFrom: false, amount: null }
    }
    return { hidden: false, prefixFrom: true, amount: minTotal }
  }

  if (hideZeroPrices && base < 0.01) {
    return { hidden: true, prefixFrom: false, amount: null }
  }

  return { hidden: false, prefixFrom: false, amount: base }
}

export function formatMenuProductCardPriceLabel(info: MenuProductCardPrice): string | null {
  if (info.hidden) return info.hint ?? null
  if (info.hint === 'Monte') return 'Monte'
  if (info.amount == null) return null
  const value = formatCurrency(info.amount)
  return info.prefixFrom ? `A partir de ${value}` : value
}
