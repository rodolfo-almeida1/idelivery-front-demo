/**
 * Preço unitário por faixa de quantidade, com suporte a mix de sabores no carrinho.
 * Ex.: Frito 0,70/un até 99; a partir de 100 un (somando sabores) → 0,60/un.
 */

export type QuantityUnitPriceTier = {
  /** Quantidade mínima de unidades reais para aplicar o preço unitário */
  minQuantity: number
  /** Preço por unidade real nesta faixa */
  unitPrice: number
}

export type QuantityFlavorLimitTier = {
  /** Quantidade mínima de unidades reais no grupo para aplicar o limite */
  minQuantity: number
  /** Máximo de sabores (produtos) distintos permitidos nesta faixa */
  maxFlavors: number
}

export type BulkPricingGroupConfig = {
  id: string
  quantityPriceTiers: QuantityUnitPriceTier[]
  mixFlavors: boolean
  quantityFlavorLimits?: QuantityFlavorLimitTier[]
}

export function parseQuantityUnitPriceTiers(raw: unknown): QuantityUnitPriceTier[] {
  if (!Array.isArray(raw)) return []
  const out: QuantityUnitPriceTier[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const minQuantity = Math.floor(Number(r.minQuantity))
    const rawUnitPrice = r.unitPrice
    const unitPrice =
      typeof rawUnitPrice === 'string'
        ? Number(rawUnitPrice.replace(',', '.'))
        : Number(rawUnitPrice)
    if (!Number.isFinite(minQuantity) || minQuantity < 1) continue
    if (!Number.isFinite(unitPrice) || unitPrice < 0) continue
    out.push({ minQuantity, unitPrice: Math.round(unitPrice * 100) / 100 })
  }
  return out.sort((a, b) => a.minQuantity - b.minQuantity)
}

/** Preço unitário conforme quantidade (usa a maior faixa com minQuantity <= qty). */
export function resolveUnitPriceForQuantity(
  quantity: number,
  tiers: QuantityUnitPriceTier[],
  fallbackUnitPrice: number
): number {
  if (quantity <= 0) return fallbackUnitPrice
  if (!tiers.length) return fallbackUnitPrice
  let price = fallbackUnitPrice
  for (const tier of tiers) {
    if (quantity >= tier.minQuantity) price = tier.unitPrice
    else break
  }
  return price
}

export function parseQuantityFlavorLimitTiers(raw: unknown): QuantityFlavorLimitTier[] {
  if (!Array.isArray(raw)) return []
  const out: QuantityFlavorLimitTier[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const minQuantity = Math.floor(Number(r.minQuantity))
    const maxFlavors = Math.floor(Number(r.maxFlavors))
    if (!Number.isFinite(minQuantity) || minQuantity < 1) continue
    if (!Number.isFinite(maxFlavors) || maxFlavors < 1) continue
    out.push({ minQuantity, maxFlavors })
  }
  return out.sort((a, b) => a.minQuantity - b.minQuantity)
}

/** Máximo de sabores distintos para a quantidade (maior faixa com minQuantity <= qty). */
export function resolveMaxFlavorsForQuantity(
  quantity: number,
  tiers: QuantityFlavorLimitTier[]
): number | null {
  if (!tiers.length) return null
  let maxFlavors = tiers[0].maxFlavors
  for (const tier of tiers) {
    if (quantity >= tier.minQuantity) maxFlavors = tier.maxFlavors
    else break
  }
  return maxFlavors
}

export function formatQuantityFlavorLimitHint(tiers: QuantityFlavorLimitTier[]): string {
  if (!tiers.length) return ''
  return tiers
    .map((t) =>
      t.minQuantity <= 1
        ? `até ${t.maxFlavors} sabores`
        : `a partir de ${t.minQuantity} un: até ${t.maxFlavors} sabores`
    )
    .join(' · ')
}

export function formatQuantityUnitPriceHint(tiers: QuantityUnitPriceTier[]): string {
  if (!tiers.length) return ''
  return tiers
    .map((t) =>
      t.minQuantity <= 1
        ? `${formatBrl(t.unitPrice)}/un`
        : `A partir de ${t.minQuantity} un: ${formatBrl(t.unitPrice)}/un`
    )
    .join(' · ')
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function countEffectiveUnits(quantity: number, partyUnitCount: number): number {
  const q = Math.max(1, Math.floor(Number(quantity) || 1))
  const units = Math.max(1, Math.floor(Number(partyUnitCount) || 1))
  return q * units
}

export type BulkPricingLineInput = {
  key: string
  productId: string
  quantity: number
  partyUnitCount: number
  basePrice: number
  variantUnitPrice: number
  extrasUnitTotal: number
  bulkPricingGroup?: BulkPricingGroupConfig | null
}

export type BulkPricingLineResult = BulkPricingLineInput & {
  effectiveUnits: number
  tierQuantityBasis: number
  resolvedVariantUnitPrice: number
  resolvedUnitPrice: number
  lineTotal: number
  bulkApplied: boolean
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Aplica faixas de atacado (com mix de sabores quando configurado). */
export function applyBulkQuantityPricing(lines: BulkPricingLineInput[]): BulkPricingLineResult[] {
  const mixedTotals = new Map<string, number>()

  for (const line of lines) {
    const group = line.bulkPricingGroup
    if (!group?.id || !group.mixFlavors) continue
    const units = countEffectiveUnits(line.quantity, line.partyUnitCount)
    mixedTotals.set(group.id, (mixedTotals.get(group.id) ?? 0) + units)
  }

  return lines.map((line) => {
    const effectiveUnits = countEffectiveUnits(line.quantity, line.partyUnitCount)
    const group = line.bulkPricingGroup
    let resolvedVariantUnitPrice = line.variantUnitPrice
    let tierQuantityBasis = effectiveUnits
    let bulkApplied = false

    if (group?.id && group.quantityPriceTiers.length > 0) {
      tierQuantityBasis = group.mixFlavors
        ? mixedTotals.get(group.id) ?? effectiveUnits
        : effectiveUnits
      resolvedVariantUnitPrice = resolveUnitPriceForQuantity(
        tierQuantityBasis,
        group.quantityPriceTiers,
        line.variantUnitPrice
      )
      bulkApplied = true
    }

    const resolvedUnitPrice = roundMoney(line.basePrice + resolvedVariantUnitPrice + line.extrasUnitTotal)
    const lineTotal = roundMoney(resolvedUnitPrice * Math.max(1, line.quantity))

    return {
      ...line,
      effectiveUnits,
      tierQuantityBasis,
      resolvedVariantUnitPrice,
      resolvedUnitPrice,
      lineTotal,
      bulkApplied,
    }
  })
}

/** Metadados mínimos do carrinho para recalcular atacado no cliente. */
export type CartBulkPricingMeta = {
  groupId: string
  mixFlavors: boolean
  tiers: QuantityUnitPriceTier[]
  flavorLimits?: QuantityFlavorLimitTier[]
  variantFallbackPrice: number
}

export type BulkGroupCartSlice = {
  productId: string
  quantity: number
  partyUnitCount?: number | null
  bulkPricingMeta?: CartBulkPricingMeta | null
}

function summarizeBulkGroupsInCart(items: BulkGroupCartSlice[]) {
  const map = new Map<
    string,
    { totalUnits: number; productIds: Set<string>; flavorLimits: QuantityFlavorLimitTier[] }
  >()

  for (const item of items) {
    const meta = item.bulkPricingMeta
    if (!meta?.groupId) continue
    const units = countEffectiveUnits(item.quantity, item.partyUnitCount ?? 1)
    const entry = map.get(meta.groupId) ?? {
      totalUnits: 0,
      productIds: new Set<string>(),
      flavorLimits: meta.flavorLimits ?? [],
    }
    entry.totalUnits += units
    entry.productIds.add(item.productId)
    if (meta.flavorLimits?.length) entry.flavorLimits = meta.flavorLimits
    map.set(meta.groupId, entry)
  }

  return map
}

/** Valida limite de sabores por grupo (apenas quando isSalgateria e há faixas configuradas). */
export function validateCartBulkFlavorLimits(
  items: BulkGroupCartSlice[],
  options: { isSalgateria: boolean }
): { ok: true } | { ok: false; message: string } {
  if (!options.isSalgateria) return { ok: true }

  for (const summary of summarizeBulkGroupsInCart(items).values()) {
    if (!summary.flavorLimits.length) continue
    const maxFlavors = resolveMaxFlavorsForQuantity(summary.totalUnits, summary.flavorLimits)
    if (maxFlavors == null) continue
    const distinct = summary.productIds.size
    if (distinct > maxFlavors) {
      return {
        ok: false,
        message: `Para ${summary.totalUnits} unidades, o pedido pode ter no máximo ${maxFlavors} sabores diferentes (você tem ${distinct}).`,
      }
    }
  }

  return { ok: true }
}

/** Simula o carrinho após adicionar/atualizar um item e valida limite de sabores. */
export function validateBulkFlavorLimitAfterChange(
  items: BulkGroupCartSlice[],
  change: BulkGroupCartSlice & { mergeSameProduct?: boolean },
  options: { isSalgateria: boolean }
): { ok: true } | { ok: false; message: string } {
  if (!options.isSalgateria || !change.bulkPricingMeta?.groupId) return { ok: true }

  const simulated: BulkGroupCartSlice[] = items.map((i) => ({ ...i }))
  const existingIdx = simulated.findIndex(
    (i) =>
      i.productId === change.productId &&
      i.bulkPricingMeta?.groupId === change.bulkPricingMeta?.groupId
  )

  if (existingIdx >= 0 && change.mergeSameProduct !== false) {
    simulated[existingIdx] = {
      ...simulated[existingIdx],
      quantity: simulated[existingIdx].quantity + change.quantity,
    }
  } else {
    simulated.push({
      productId: change.productId,
      quantity: change.quantity,
      partyUnitCount: change.partyUnitCount,
      bulkPricingMeta: change.bulkPricingMeta,
    })
  }

  return validateCartBulkFlavorLimits(simulated, options)
}

export type CartBulkPricingItem = {
  productId: string
  quantity: number
  price: number
  partyUnitCount?: number | null
  variants: Array<{ id?: string; name: string; price?: number }>
  extras: Array<{ price: number }>
  bulkPricingMeta?: CartBulkPricingMeta | null
  pizzaMultiFlavor?: { unitPrice: number; slotCount: number } | null
}

export type ResolvedCartLine = CartBulkPricingItem & {
  resolvedUnitPrice: number
  lineTotal: number
  bulkApplied: boolean
  tierQuantityBasis?: number
}

export function resolveCartLinesWithBulkPricing(items: CartBulkPricingItem[]): ResolvedCartLine[] {
  const inputs: BulkPricingLineInput[] = items.map((item, index) => {
    const variantTotal = item.variants.reduce((s, v) => s + (v.price ?? 0), 0)
    const extrasTotal = item.extras.reduce((s, e) => s + e.price, 0)
    const meta = item.bulkPricingMeta

    return {
      key: String(index),
      productId: item.productId,
      quantity: item.quantity,
      partyUnitCount: item.partyUnitCount ?? 1,
      basePrice: item.price,
      variantUnitPrice: meta ? meta.variantFallbackPrice : variantTotal,
      extrasUnitTotal: extrasTotal,
      bulkPricingGroup: meta
        ? {
            id: meta.groupId,
            quantityPriceTiers: meta.tiers,
            mixFlavors: meta.mixFlavors,
          }
        : null,
    }
  })

  // Pizza multi-flavor e itens sem atacado mantêm cálculo legado
  const bulkIndexes = new Set(
    inputs.map((line, idx) => (line.bulkPricingGroup ? idx : -1)).filter((i) => i >= 0)
  )

  const bulkResults = applyBulkQuantityPricing(inputs.filter((_, idx) => bulkIndexes.has(idx)))
  const bulkByKey = new Map(bulkResults.map((r) => [r.key, r]))

  return items.map((item, index) => {
    if (item.pizzaMultiFlavor?.unitPrice != null && item.pizzaMultiFlavor.slotCount > 1) {
      const unit =
        item.pizzaMultiFlavor.unitPrice +
        item.extras.reduce((s, e) => s + e.price, 0)
      return {
        ...item,
        resolvedUnitPrice: unit,
        lineTotal: roundMoney(unit * item.quantity),
        bulkApplied: false,
      }
    }

    const bulk = bulkByKey.get(String(index))
    if (bulk) {
      return {
        ...item,
        resolvedUnitPrice: bulk.resolvedUnitPrice,
        lineTotal: bulk.lineTotal,
        bulkApplied: bulk.bulkApplied,
        tierQuantityBasis: bulk.tierQuantityBasis,
      }
    }

    const variantTotal = item.variants.reduce((s, v) => s + (v.price ?? 0), 0)
    const extrasTotal = item.extras.reduce((s, e) => s + e.price, 0)
    const unit = item.price + variantTotal + extrasTotal
    return {
      ...item,
      resolvedUnitPrice: unit,
      lineTotal: roundMoney(unit * item.quantity),
      bulkApplied: false,
    }
  })
}

export function cartSubtotalWithBulkPricing(items: CartBulkPricingItem[]): number {
  return resolveCartLinesWithBulkPricing(items).reduce((sum, line) => sum + line.lineTotal, 0)
}
