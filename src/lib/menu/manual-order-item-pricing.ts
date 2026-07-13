/**
 * Precificação de linha no Novo Pedido (PDV) — mesma regra do cardápio público (MenuClient).
 */
import {
  normalizeComplementPricingMode,
  parseComplementPriceTiers,
  tieredPriceForSelectionCount,
  type ComplementPriceTier,
  type ComplementPricingMode,
} from '@/lib/menu/complement-pricing'
import { getProductOptionGroups, normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'

export type ManualOrderExtra = {
  id: string
  name: string
  price: number
  kind?: string | null
  groupKey?: string | null
  isOutOfStock?: boolean
  chargeEvenIfIncluded?: boolean
}

export type ManualOrderProductLike = {
  price: number
  displayPrice?: number
  isBuildYourOwn?: boolean
  buildYourOwnBasePrice?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  buildYourOwnCustomGroups?: unknown
  variants?: Array<{ id: string; name: string; price: number; variantGroup?: string | null }>
  extras: ManualOrderExtra[]
}

export type ManualOrderGroupConfig = {
  key: string
  name: string
  minRequired?: number | null
  maxAllowed?: number | null
  maxIncluded?: number | null
  includedCount?: number | null
  pricePerExtra?: number | null
  selectionType?: 'CHECKBOX' | 'RADIO' | 'QUANTITY'
  pricingMode?: ComplementPricingMode
  priceTiers?: ComplementPriceTier[]
  order?: number
}

export function getManualOrderProductGroups(
  product: ManualOrderProductLike | null | undefined
): ManualOrderGroupConfig[] {
  if (!product) return []
  return getProductOptionGroups(product).map((g) => ({
    key: g.key,
    name: g.name,
    minRequired: g.minRequired,
    maxAllowed: g.maxAllowed,
    maxIncluded: g.maxIncluded ?? g.includedCount,
    includedCount: g.includedCount,
    pricePerExtra: g.pricePerExtra ?? g.extraUnitPrice,
    order: g.order,
    selectionType: g.selectionType,
    pricingMode: g.pricingMode,
    priceTiers: g.priceTiers,
  }))
}

export function getManualOrderBasePrice(product: ManualOrderProductLike): number {
  if (typeof product.displayPrice === 'number' && !Number.isNaN(product.displayPrice)) {
    return product.displayPrice
  }
  if (
    product.isBuildYourOwn &&
    (product.price === 0 || product.price < 0.01) &&
    product.buildYourOwnBasePrice != null
  ) {
    const base = Number(product.buildYourOwnBasePrice)
    return Number.isNaN(base) ? product.price : base
  }
  return product.price
}

function applyGroupPricing<T extends { name: string; price: number; chargeEvenIfIncluded?: boolean }>(
  rawExtras: T[],
  applyIncludedRules: boolean,
  maxIncluded?: number | null,
  pricePerExtra?: number | null
): T[] {
  if (!applyIncludedRules || maxIncluded == null || maxIncluded < 0) {
    return rawExtras.map((e) => ({ ...e }))
  }
  const extraPrice = pricePerExtra != null && pricePerExtra >= 0 ? Number(pricePerExtra) : 0
  let includedSlotsUsed = 0
  return rawExtras.map((e) => {
    const itemPrice = Number(e.price || 0)
    if (e.chargeEvenIfIncluded) {
      return { ...e, price: itemPrice > 0 ? itemPrice : extraPrice }
    }
    if (includedSlotsUsed < maxIncluded) {
      includedSlotsUsed += 1
      return { ...e, price: 0 }
    }
    return { ...e, price: itemPrice > 0 ? itemPrice : extraPrice }
  })
}

export function priceManualOrderCustomGroup(
  group: ManualOrderGroupConfig,
  items: Array<{
    extraId: string
    name: string
    price: number
    chargeEvenIfIncluded?: boolean
    quantity?: number
  }>,
  applyIncludedRules: boolean
): Array<{ extraId: string; name: string; price: number }> {
  if (group.pricingMode === 'TIERED' && group.priceTiers && group.priceTiers.length > 0) {
    const selectedCount = items.reduce((sum, e) => sum + Math.max(1, e.quantity ?? 1), 0)
    const total = tieredPriceForSelectionCount(selectedCount, group.priceTiers)
    if (selectedCount <= 0 || total <= 0) return []
    return [
      {
        extraId: `tier-${group.key}`,
        name: `${group.name} (${selectedCount} ${selectedCount === 1 ? 'opção' : 'opções'})`,
        price: total,
      },
    ]
  }

  const expanded = items.flatMap((e) =>
    Array.from({ length: Math.max(1, e.quantity ?? 1) }, () => ({
      extraId: e.extraId,
      name: e.name,
      price: e.price || 0,
      chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
    }))
  )

  return applyGroupPricing(
    expanded,
    applyIncludedRules,
    group.maxIncluded,
    group.pricePerExtra
  ).map(({ extraId, name, price }) => ({ extraId, name, price }))
}

export type ManualOrderLinePricingInput = {
  product: ManualOrderProductLike
  selectedVariantIds: string[]
  /** extraId → qty (0 = não selecionado) */
  selectedExtras: Record<string, number>
}

export type ManualOrderPricedExtra = { extraId: string; name: string; price: number }

export type ManualOrderLinePricingResult = {
  unitPrice: number
  variants: Array<{ variantId: string; name: string; price: number; variantGroup?: string }>
  extras: ManualOrderPricedExtra[]
}

/** Calcula preço unitário e extras precificados (cozinha/copa + cardápio público). */
export function computeManualOrderLinePricing(
  input: ManualOrderLinePricingInput
): ManualOrderLinePricingResult {
  const { product, selectedVariantIds, selectedExtras } = input
  const isByo = Boolean(product.isBuildYourOwn)
  const shouldApplyIncludedRules = isByo

  const variantObjects = (product.variants ?? [])
    .filter((v) => selectedVariantIds.includes(v.id))
    .map((v) => ({
      variantId: v.id,
      name: v.name,
      price: v.price || 0,
      variantGroup: v.variantGroup ?? undefined,
    }))

  const isExtraOn = (id: string) => (selectedExtras[id] || 0) > 0

  const recheiosDisponiveis = product.extras.filter((e) =>
    isByo ? (e.kind === 'RECHEIO' || !e.kind) && !e.isOutOfStock : e.kind !== 'GROUP' && !e.isOutOfStock
  )
  const adicionaisDisponiveis = product.extras.filter(
    (e) => isByo && e.kind === 'EXTRA' && !e.isOutOfStock
  )

  const rawRecheioObjects = recheiosDisponiveis
    .filter((e) => isExtraOn(e.id))
    .flatMap((e) =>
      Array.from({ length: selectedExtras[e.id] || 0 }, () => ({
        extraId: e.id,
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
      }))
    )

  const rawAdicionalObjects = adicionaisDisponiveis
    .filter((e) => isExtraOn(e.id))
    .flatMap((e) =>
      Array.from({ length: selectedExtras[e.id] || 0 }, () => ({
        extraId: e.id,
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
      }))
    )

  const groupConfigs = getManualOrderProductGroups(product)
  const rawCustomGroups = groupConfigs.map((group) => ({
    group,
    extras: product.extras
      .filter(
        (e) =>
          e.kind === 'GROUP' &&
          !e.isOutOfStock &&
          normalizeOptionGroupKey(e.groupKey) === normalizeOptionGroupKey(group.key) &&
          isExtraOn(e.id)
      )
      .map((e) => ({
        extraId: e.id,
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
        quantity:
          group.selectionType === 'QUANTITY' ? Math.max(1, selectedExtras[e.id] || 0) : 1,
      })),
  }))

  const recheiosPrecificados = shouldApplyIncludedRules
    ? applyGroupPricing(
        rawRecheioObjects,
        true,
        product.buildYourOwnMaxRecheiosIncluded ?? null,
        product.buildYourOwnPricePerExtraRecheio ?? null
      ).map(({ extraId, name, price }) => ({ extraId, name, price }))
    : rawRecheioObjects.map(({ extraId, name, price }) => ({ extraId, name, price }))

  const adicionaisPrecificados = shouldApplyIncludedRules
    ? applyGroupPricing(
        rawAdicionalObjects,
        true,
        product.buildYourOwnMaxExtrasIncluded ?? null,
        product.buildYourOwnPricePerExtraAdicional ?? null
      ).map(({ extraId, name, price }) => ({ extraId, name, price }))
    : rawAdicionalObjects.map(({ extraId, name, price }) => ({ extraId, name, price }))

  const customPrecificados = rawCustomGroups.flatMap(({ group, extras }) =>
    priceManualOrderCustomGroup(group, extras, shouldApplyIncludedRules)
  )

  const extras = [...recheiosPrecificados, ...adicionaisPrecificados, ...customPrecificados]
  const variantTotal = variantObjects.reduce((s, v) => s + v.price, 0)
  const extraTotal = extras.reduce((s, e) => s + e.price, 0)
  const unitPrice = getManualOrderBasePrice(product) + variantTotal + extraTotal

  return {
    unitPrice: Math.round(unitPrice * 100) / 100,
    variants: variantObjects,
    extras,
  }
}

export function computeManualOrderPreviewTotal(input: ManualOrderLinePricingInput): number {
  return computeManualOrderLinePricing(input).unitPrice
}
