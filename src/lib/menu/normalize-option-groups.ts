/**
 * Motor unificado (Fase 3): lê produtos legados e novos e devolve grupos no formato atual.
 */

import type {
  ComplementPriceTier,
  ComplementPricingMode,
} from '@/lib/menu/complement-pricing'
import { normalizeComplementPricingMode, parseComplementPriceTiers } from '@/lib/menu/complement-pricing'
import type { StoredOptionGroup, TemplateSelectionType } from '@/lib/menu/menu-templates'

export type NormalizedOptionGroup = {
  key: string
  name: string
  selectionType: TemplateSelectionType
  minRequired: number
  maxAllowed: number | null
  includedCount: number
  allowExtra: boolean
  maxExtraCount: number | null
  extraUnitPrice: number
  autoAdvance: boolean
  showPriceOnlyAfterIncluded: boolean
  order: number
  /** Legado: maxIncluded / pricePerExtra */
  maxIncluded: number | null
  pricePerExtra: number | null
  pricingMode: ComplementPricingMode
  priceTiers: ComplementPriceTier[]
}

type ProductLike = {
  isBuildYourOwn?: boolean
  buildYourOwnCustomGroups?: unknown
  buildYourOwnRecheiosLabel?: string | null
  buildYourOwnMinRecheios?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
}

/** Chave estável para comparar groupKey entre categoria, produto e modelo em massa */
export function normalizeOptionGroupKey(key: string | null | undefined): string {
  return String(key || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function num(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function normalizeOne(raw: Record<string, unknown>, order: number): NormalizedOptionGroup | null {
  const key = String(raw.key || raw.name || `etapa-${order + 1}`)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const name = String(raw.name || key).trim()
  if (!name) return null

  const selectionType: TemplateSelectionType =
    raw.selectionType === 'RADIO' || raw.selectionType === 'QUANTITY' ? raw.selectionType : 'CHECKBOX'

  const maxAllowed = num(raw.maxAllowed)
  const includedCount =
    num(raw.includedCount) ??
    num(raw.maxIncluded) ??
    0
  const minRequired = num(raw.minRequired) ?? 0

  return {
    key,
    name,
    selectionType,
    minRequired: Math.max(0, minRequired),
    maxAllowed: maxAllowed != null && maxAllowed > 0 ? maxAllowed : null,
    includedCount: Math.max(0, includedCount ?? 0),
    allowExtra: Boolean(raw.allowExtra),
    maxExtraCount: num(raw.maxExtraCount),
    extraUnitPrice: num(raw.extraUnitPrice) ?? num(raw.pricePerExtra) ?? 0,
    autoAdvance: Boolean(raw.autoAdvance),
    showPriceOnlyAfterIncluded: Boolean(raw.showPriceOnlyAfterIncluded),
    order: num(raw.order) ?? order,
    maxIncluded: num(raw.maxIncluded),
    pricePerExtra: num(raw.pricePerExtra),
    pricingMode: normalizeComplementPricingMode(raw.pricingMode),
    priceTiers: parseComplementPriceTiers(raw.priceTiers),
  }
}

/** Grupos explícitos em buildYourOwnCustomGroups (formato novo ou importado) */
export function parseStoredOptionGroups(raw: unknown): NormalizedOptionGroup[] {
  if (!Array.isArray(raw)) return []
  const out: NormalizedOptionGroup[] = []
  raw.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return
    const g = normalizeOne(row as Record<string, unknown>, idx)
    if (g) out.push(g)
  })
  return out.sort((a, b) => a.order - b.order)
}

/**
 * Se o produto antigo só usava campos soltos (recheios/extras globais), sintetiza um grupo.
 */
function legacySyntheticGroups(product: ProductLike): NormalizedOptionGroup[] {
  const groups: NormalizedOptionGroup[] = []
  const minRec = num(product.buildYourOwnMinRecheios) ?? 0
  const maxRecInc = num(product.buildYourOwnMaxRecheiosIncluded)
  const priceRec = num(product.buildYourOwnPricePerExtraRecheio) ?? 0
  const maxExtInc = num(product.buildYourOwnMaxExtrasIncluded)
  const priceExt = num(product.buildYourOwnPricePerExtraAdicional) ?? 0
  const recheioLabel = product.buildYourOwnRecheiosLabel?.trim() || 'Sabores'

  if (minRec > 0 || maxRecInc != null || priceRec > 0) {
    groups.push({
      key: 'recheios',
      name: recheioLabel,
      selectionType: 'CHECKBOX',
      minRequired: minRec,
      maxAllowed: null,
      includedCount: maxRecInc ?? 0,
      allowExtra: priceRec > 0,
      maxExtraCount: null,
      extraUnitPrice: priceRec,
      autoAdvance: false,
      showPriceOnlyAfterIncluded: false,
      order: 0,
      maxIncluded: maxRecInc,
      pricePerExtra: priceRec,
      pricingMode: 'PER_ITEM',
      priceTiers: [],
    })
  }

  if ((maxExtInc != null && maxExtInc > 0) || priceExt > 0) {
    groups.push({
      key: 'extras',
      name: 'Adicionais',
      selectionType: 'CHECKBOX',
      minRequired: 0,
      maxAllowed: null,
      includedCount: maxExtInc ?? 0,
      allowExtra: priceExt > 0,
      maxExtraCount: null,
      extraUnitPrice: priceExt,
      autoAdvance: false,
      showPriceOnlyAfterIncluded: false,
      order: 1,
      maxIncluded: maxExtInc,
      pricePerExtra: priceExt,
      pricingMode: 'PER_ITEM',
      priceTiers: [],
    })
  }

  return groups
}

/** Entrada única para cardápio, PDV e compositor */
export function getProductOptionGroups(product: ProductLike): NormalizedOptionGroup[] {
  const fromJson = parseStoredOptionGroups(product.buildYourOwnCustomGroups)
  if (fromJson.length > 0) return fromJson
  if (!product.isBuildYourOwn) return []
  return legacySyntheticGroups(product)
}

/** Mescla grupos da categoria com os do produto (produto prevalece em keys iguais) */
export function mergeCategoryDefaultGroups(
  categoryDefaults: unknown,
  productGroups: NormalizedOptionGroup[]
): NormalizedOptionGroup[] {
  const defaults = parseStoredOptionGroups(categoryDefaults)
  if (defaults.length === 0) return productGroups
  const byKey = new Map<string, NormalizedOptionGroup>()
  for (const g of defaults) byKey.set(g.key, g)
  for (const g of productGroups) byKey.set(g.key, g)
  return [...byKey.values()].sort((a, b) => a.order - b.order)
}

/** Para persistência na API (compatível com buildYourOwnCustomGroups atual) */
export function toStoredOptionGroups(groups: NormalizedOptionGroup[]): StoredOptionGroup[] {
  return groups.map((g, idx) => ({
    key: g.key,
    name: g.name,
    selectionType: g.selectionType,
    minRequired: g.minRequired,
    maxAllowed: g.maxAllowed,
    includedCount: g.includedCount,
    maxIncluded: g.maxIncluded ?? g.includedCount,
    allowExtra: g.allowExtra,
    maxExtraCount: g.maxExtraCount,
    extraUnitPrice: g.extraUnitPrice,
    pricePerExtra: g.pricePerExtra ?? g.extraUnitPrice,
    autoAdvance: g.autoAdvance,
    showPriceOnlyAfterIncluded: g.showPriceOnlyAfterIncluded,
    order: g.order ?? idx,
    pricingMode: g.pricingMode,
    priceTiers: g.priceTiers,
  }))
}
