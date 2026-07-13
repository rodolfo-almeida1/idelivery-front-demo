export type ComplementPricingMode = 'PER_ITEM' | 'TIERED'

export type ComplementPriceTier = {
  /** Quantidade de itens selecionados no grupo */
  count: number
  /** Valor total adicionado ao pedido nessa faixa (não é por item) */
  price: number
}

export function parseComplementPriceTiers(raw: unknown): ComplementPriceTier[] {
  if (!Array.isArray(raw)) return []
  const out: ComplementPriceTier[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const count = Math.floor(Number(r.count))
    const price = Number(r.price)
    if (!Number.isFinite(count) || count < 1) continue
    if (!Number.isFinite(price) || price < 0) continue
    out.push({ count, price: Math.round(price * 100) / 100 })
  }
  return out.sort((a, b) => a.count - b.count)
}

export function normalizeComplementPricingMode(raw: unknown): ComplementPricingMode {
  return raw === 'TIERED' ? 'TIERED' : 'PER_ITEM'
}

/** Valor total do grupo conforme quantidade selecionada (usa a maior faixa com count <= seleção). */
export function tieredPriceForSelectionCount(
  selectedCount: number,
  tiers: ComplementPriceTier[]
): number {
  if (selectedCount <= 0 || tiers.length === 0) return 0
  let total = 0
  for (const tier of tiers) {
    if (tier.count <= selectedCount) total = tier.price
    else break
  }
  return total
}

export function formatTieredPricingHint(tiers: ComplementPriceTier[]): string {
  if (!tiers.length) return ''
  return tiers
    .map((t) => `${t.count} ${t.count === 1 ? 'opção' : 'opções'}: +${formatBrl(t.price)}`)
    .join(' · ')
}

export type GroupSelectionLimits = {
  maxAllowed?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  pricingMode?: ComplementPricingMode
  priceTiers?: ComplementPriceTier[]
}

/** Máximo de opções selecionáveis no grupo (ao atingir, as demais ficam indisponíveis). */
export function getGroupSelectionMaxCap(group: GroupSelectionLimits): number | null {
  if (group.maxAllowed != null && group.maxAllowed > 0) {
    return Math.floor(Number(group.maxAllowed))
  }
  if (group.pricingMode === 'TIERED' && group.priceTiers?.length) {
    const maxTier = Math.max(...group.priceTiers.map((t) => t.count))
    if (maxTier > 0) return maxTier
  }
  const maxInc = group.maxIncluded
  if (maxInc != null && maxInc > 0) {
    const canPayExtra =
      group.pricePerExtra != null && Number(group.pricePerExtra) > 0
    if (!canPayExtra) return Math.floor(Number(maxInc))
  }
  return null
}

/** Total de unidades selecionadas no grupo (somável soma qty; demais contam itens distintos). */
export function countSelectedUnitsInGroup(
  selectionType: string | undefined,
  itemIds: string[],
  getQuantity: (id: string) => number
): number {
  if (selectionType === 'QUANTITY') {
    return itemIds.reduce((sum, id) => sum + Math.max(0, getQuantity(id)), 0)
  }
  return itemIds.filter((id) => getQuantity(id) > 0).length
}

/** Verifica se alterar a qty de um item ultrapassa o máximo do grupo. */
export function wouldExceedGroupMaxCap(
  maxCap: number | null,
  currentTotalInGroup: number,
  currentItemQty: number,
  nextItemQty: number
): boolean {
  if (maxCap == null || maxCap <= 0) return false
  const nextTotal = currentTotalInGroup - currentItemQty + nextItemQty
  return nextTotal > maxCap
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
