/**
 * Utilitários para pedidos de festa (salgados por quantidade livre).
 */

import {
  parseQuantityFlavorLimitTiers,
  parseQuantityUnitPriceTiers,
  resolveMaxFlavorsForQuantity,
  resolveUnitPriceForQuantity,
  type CartBulkPricingMeta,
  type QuantityFlavorLimitTier,
  type QuantityUnitPriceTier,
} from '@/lib/menu/bulk-quantity-pricing'
import { formatCurrency } from '@/lib/utils/format'

/** Quantidade mínima padrão para pedidos de festa com quantidade livre (fallback). */
export const SALGATERIA_FESTA_MIN_QUANTITY = 30

/** Incremento padrão de quantidade no atacado avulso do cardápio. */
export const SALGATERIA_FESTA_QUANTITY_STEP = 10

export function resolveSalgateriaFestaMinQuantity(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return SALGATERIA_FESTA_MIN_QUANTITY
  return Math.floor(n)
}

export function resolveSalgateriaFestaQuantityStep(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return SALGATERIA_FESTA_QUANTITY_STEP
  return Math.floor(n)
}

/** Quantidades válidas no atacado avulso: qualquer inteiro >= mínimo. O passo só afeta os botões +/-. */
export function isValidBulkPartyQuantity(
  quantity: number,
  minQuantity: number,
  _step?: number
): boolean {
  const qty = Math.floor(Number(quantity))
  const minQty = Math.max(1, Math.floor(Number(minQuantity) || 1))
  return Number.isFinite(qty) && qty >= minQty
}

/** Ao digitar/sair do campo: só garante o mínimo (não arredonda para grade do passo). */
export function snapBulkPartyQuantity(
  quantity: number,
  minQuantity: number,
  _step?: number
): number {
  const minQty = Math.max(1, Math.floor(Number(minQuantity) || 1))
  const parsed = Math.floor(Number(quantity))
  if (!Number.isFinite(parsed) || parsed < minQty) return minQty
  return parsed
}

/** Soma unidades reais do carrinho (encomenda de festa / atacado). */
export function countPartyOrderUnits(
  items: Array<{ quantity: number; partyUnitCount?: number | null }>
): number {
  return items.reduce((sum, item) => {
    const unitsPerLine = Math.max(1, Math.floor(Number(item.partyUnitCount ?? 1)))
    return sum + unitsPerLine * Math.max(1, Math.floor(Number(item.quantity || 1)))
  }, 0)
}

export type FestaFlavorProduct = {
  id: string
  name: string
  image?: string | null
  price: number
  partyUnitCount?: number | null
  variants: Array<{
    id: string
    name: string
    price: number
    bulkPricingGroup?: {
      id: string
      mixFlavors: boolean
      quantityPriceTiers: unknown
      quantityFlavorLimits?: unknown
    } | null
  }>
}

export type FestaPreparoOption = {
  key: string
  label: string
  bulkGroupId: string
  tiers: QuantityUnitPriceTier[]
  flavorLimits: QuantityFlavorLimitTier[]
  mixFlavors: boolean
}

export type FestaBulkGroup = {
  id: string
  name?: string | null
  mixFlavors: boolean
  quantityPriceTiers: unknown
  quantityFlavorLimits?: unknown
}

function normalizePreparoKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function variantMatchesGroupName(variantName: string, groupName?: string | null): boolean {
  if (!groupName) return false
  const v = normalizePreparoKey(variantName)
  const g = normalizePreparoKey(groupName)
  return g.includes(v) || v.includes(g)
}

export function resolveBulkGroupForVariant(
  variant: { name: string; bulkPricingGroupId?: string | null; bulkPricingGroup?: FestaBulkGroup | null },
  fallbackGroups: FestaBulkGroup[] = []
): FestaBulkGroup | null {
  if (variant.bulkPricingGroup?.id) return variant.bulkPricingGroup
  if (variant.bulkPricingGroupId) {
    const byId = fallbackGroups.find((g) => g.id === variant.bulkPricingGroupId)
    if (byId) return byId
  }
  return (
    fallbackGroups.find((g) => variantMatchesGroupName(variant.name, g.name)) ?? null
  )
}

/** Produtos da categoria com variação vinculada a grupo de atacado. */
export function getFestaFlavorProducts(
  products: FestaFlavorProduct[],
  fallbackGroups: FestaBulkGroup[] = []
): FestaFlavorProduct[] {
  return products.filter((p) =>
    p.variants.some((v) => Boolean(resolveBulkGroupForVariant(v, fallbackGroups)?.id))
  )
}

export function categorySupportsFestaBuilder(
  products: FestaFlavorProduct[],
  fallbackGroups: FestaBulkGroup[] = []
): boolean {
  return getFestaFlavorProducts(products, fallbackGroups).length >= 1
}

/** Opções Cru/Frito (ou outras) agrupadas por bulk group na categoria. */
export function getFestaPreparoOptions(
  products: FestaFlavorProduct[],
  fallbackGroups: FestaBulkGroup[] = []
): FestaPreparoOption[] {
  const map = new Map<string, FestaPreparoOption>()

  for (const product of getFestaFlavorProducts(products, fallbackGroups)) {
    for (const variant of product.variants) {
      const group = resolveBulkGroupForVariant(variant, fallbackGroups)
      if (!group?.id) continue
      if (map.has(group.id)) continue
      map.set(group.id, {
        key: group.id,
        label: variant.name.trim() || 'Preparo',
        bulkGroupId: group.id,
        tiers: parseQuantityUnitPriceTiers(group.quantityPriceTiers),
        flavorLimits: parseQuantityFlavorLimitTiers(group.quantityFlavorLimits),
        mixFlavors: group.mixFlavors !== false,
      })
    }
  }

  return Array.from(map.values())
}

export function getVariantForPreparo(
  product: FestaFlavorProduct,
  preparoKey: string,
  fallbackGroups: FestaBulkGroup[] = []
): FestaFlavorProduct['variants'][0] | null {
  return (
    product.variants.find((v) => resolveBulkGroupForVariant(v, fallbackGroups)?.id === preparoKey) ??
    product.variants.find(
      (v) =>
        normalizePreparoKey(v.name) === normalizePreparoKey(preparoKey)
    ) ??
    null
  )
}

export function festaProductsForPreparo(
  products: FestaFlavorProduct[],
  preparoKey: string,
  fallbackGroups: FestaBulkGroup[] = []
): FestaFlavorProduct[] {
  return getFestaFlavorProducts(products, fallbackGroups).filter(
    (p) => getVariantForPreparo(p, preparoKey, fallbackGroups) != null
  )
}

export function resolveFestaUnitPrice(
  totalUnits: number,
  preparo: FestaPreparoOption,
  fallbackUnitPrice: number
): number {
  return resolveUnitPriceForQuantity(totalUnits, preparo.tiers, fallbackUnitPrice)
}

export function resolveFestaMaxFlavors(
  totalUnits: number,
  preparo: FestaPreparoOption
): number | null {
  return resolveMaxFlavorsForQuantity(totalUnits, preparo.flavorLimits)
}

/** Texto compacto com faixas de preço (ex.: a partir de 100: R$ 0,60/un). */
export function formatFestaPriceTierHint(tiers: QuantityUnitPriceTier[]): string {
  if (!tiers.length) return ''
  return tiers
    .map((t) => `A partir de ${t.minQuantity}: ${formatCurrency(t.unitPrice)}/un`)
    .join(' · ')
}

/** Texto compacto com limites de sabores por quantidade. */
export function formatFestaFlavorLimitHint(tiers: QuantityFlavorLimitTier[]): string {
  if (!tiers.length) return ''
  return tiers
    .slice(0, 4)
    .map((t) => `${t.minQuantity}+ = ${t.maxFlavors} sabor${t.maxFlavors > 1 ? 'es' : ''}`)
    .join(' · ')
}

export function buildBulkPricingMeta(
  preparo: FestaPreparoOption,
  variantFallbackPrice: number
): CartBulkPricingMeta {
  return {
    groupId: preparo.bulkGroupId,
    mixFlavors: preparo.mixFlavors,
    tiers: preparo.tiers,
    flavorLimits: preparo.flavorLimits,
    variantFallbackPrice,
  }
}
