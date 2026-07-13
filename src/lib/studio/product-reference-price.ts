/** Mesma regra de `GET /api/products` (preço exibido no cardápio). */
export function studioReferenceProductDisplayPriceValue(p: {
  price: unknown
  buildYourOwnBasePrice: unknown | null
  isBuildYourOwn: boolean | null
}): number | null {
  const price = Number(p.price)
  const basePrice = p.buildYourOwnBasePrice != null ? Number(p.buildYourOwnBasePrice) : null
  const isBuildYourOwn = Boolean(p.isBuildYourOwn)
  const displayPrice =
    isBuildYourOwn && (price === 0 || price < 0.01) && basePrice != null && !Number.isNaN(basePrice)
      ? basePrice
      : price
  if (Number.isNaN(displayPrice) || displayPrice < 0) return null
  return displayPrice
}

export function formatStudioPriceBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

/** Preço "por" (exibido) e opcionalmente "de" (list price), como no cardápio. */
export function studioReferenceProductPriceReferenceStrings(p: {
  price: unknown
  comparePrice: unknown | null
  discountPercent?: unknown | null
  buildYourOwnBasePrice: unknown | null
  isBuildYourOwn: boolean | null
}): { porFormatted: string | null; deFormatted: string | null } {
  const porVal = studioReferenceProductDisplayPriceValue(p)
  if (porVal == null) return { porFormatted: null, deFormatted: null }
  const pct = p.discountPercent != null ? Number(p.discountPercent) : NaN
  const listFromPct =
    Number.isFinite(pct) && pct > 0 && pct < 100 ? porVal / (1 - pct / 100) : NaN
  const hasDeFromPct = Number.isFinite(listFromPct) && listFromPct > porVal + 0.009
  return {
    porFormatted: formatStudioPriceBrl(porVal),
    deFormatted: hasDeFromPct ? formatStudioPriceBrl(listFromPct) : null,
  }
}
