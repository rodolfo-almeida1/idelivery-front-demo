/** Produto mínimo para cálculo de preço multi-sabor (cardápio público). */
export type PizzaFlavorProduct = {
  id: string
  name: string
  price: number
  variants: Array<{ id: string; name: string; price: number; variantGroup?: string | null }>
}

export function normalizePizzaPricingMode(raw: string | null | undefined): 'HIGHEST' | 'AVERAGE' {
  return raw === 'AVERAGE' ? 'AVERAGE' : 'HIGHEST'
}

/** Preço do produto no tamanho escolhido (base + adicional da variação com mesmo nome). */
export function flavorUnitPriceAtVariantName(
  flavor: PizzaFlavorProduct,
  chosenVariantName: string
): number {
  const base = Number(flavor.price || 0)
  const needle = chosenVariantName.trim().toLowerCase()
  const v = flavor.variants?.find((x) => x.name.trim().toLowerCase() === needle)
  return base + Number(v?.price || 0)
}

/** Preço exibido por sabor na lista (metade/terço quando pizza multi-partes). */
export function flavorDisplayPriceAtVariantName(
  flavor: PizzaFlavorProduct,
  chosenVariantName: string,
  slotCount: number
): number {
  const full = flavorUnitPriceAtVariantName(flavor, chosenVariantName)
  if (slotCount <= 1) return full
  return Math.round((full / slotCount) * 100) / 100
}

export function computePizzaMultiUnitPrice(
  flavors: PizzaFlavorProduct[],
  chosenVariantName: string,
  mode: 'HIGHEST' | 'AVERAGE'
): number {
  if (!flavors.length) return 0
  const prices = flavors.map((f) => flavorUnitPriceAtVariantName(f, chosenVariantName))
  if (mode === 'AVERAGE') {
    return Math.round((prices.reduce((a, b) => a + b, 0) / prices.length) * 100) / 100
  }
  return Math.max(...prices)
}

/** Ex.: `1/2 Calabresa / 1/2 Mussarela` ou `1/3 A / 1/3 B / 1/3 C`. */
export function formatPizzaMultiFlavorParts(slotCount: number, flavorNames: string[]): string {
  if (flavorNames.length <= 1) return flavorNames[0] || ''
  const fraction = slotCount === 3 ? '1/3' : '1/2'
  return flavorNames.map((name) => `${fraction} ${name.trim()}`).join(' / ')
}

export function formatPizzaMultiProductName(
  slotCount: number,
  sizeLabel: string,
  flavorNames: string[],
  productLabel = 'Pizza'
): string {
  if (slotCount <= 1 || flavorNames.length <= 1) {
    return flavorNames[0] || productLabel
  }
  const parts = formatPizzaMultiFlavorParts(slotCount, flavorNames)
  const size =
    sizeLabel && sizeLabel !== '—' && sizeLabel.trim() ? ` (${sizeLabel.trim()})` : ''
  return `${productLabel}${size} — ${parts}`
}

export type ParsedPizzaKitchenNote = {
  slotCount: number
  sizeLabel: string
  flavorNames: string[]
  productLabel: string
}

/** Extrai metadados da nota gerada em `formatPizzaKitchenNote` (pedidos já gravados). */
export function parsePizzaKitchenNote(notes?: string | null): ParsedPizzaKitchenNote | null {
  if (!notes?.trim()) return null
  const match = notes.match(
    /🔀\s*Pizza\s+(\d+)\s+sabores\s*\|\s*Tamanho:\s*([^|]+)\|\s*([^|]+)\|/i
  )
  if (!match) return null
  const slotCount = Math.max(2, parseInt(match[1], 10) || 2)
  const sizeLabel = match[2].trim()
  const flavorNames = match[3]
    .split('+')
    .map((s) => s.trim())
    .filter(Boolean)
  if (flavorNames.length < 2) return null
  return { slotCount, sizeLabel, flavorNames, productLabel: 'Pizza' }
}

export function formatPizzaKitchenNote(
  slotCount: number,
  sizeLabel: string,
  flavors: Array<{ name: string }>,
  pricingMode: string,
  categoryMixSurchargeDetails: string[] = []
): string {
  const names = flavors.map((f) => f.name.trim()).filter(Boolean).join(' + ')
  const rule = pricingMode === 'AVERAGE' ? 'Preço: média dos sabores' : 'Preço: maior valor entre os sabores'
  if (slotCount <= 1) return ''
  const mix =
    categoryMixSurchargeDetails.length > 0
      ? ` | ${categoryMixSurchargeDetails.join(' | ')}`
      : ''
  return `🔀 Pizza ${slotCount} sabores | Tamanho: ${sizeLabel} | ${names} | ${rule}${mix}`
}
