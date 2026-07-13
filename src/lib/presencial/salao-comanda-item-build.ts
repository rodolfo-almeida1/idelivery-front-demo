import {
  normalizeComplementPricingMode,
  parseComplementPriceTiers,
  tieredPriceForSelectionCount,
  type ComplementPriceTier,
  type ComplementPricingMode,
} from '@/lib/menu/complement-pricing'
import {
  buildMesaQrComandaItem,
  mesaQrHasComplexGroupPricing,
  type MesaQrBuiltItem,
  type MesaQrExtra,
  type MesaQrProductForBuild,
  type MesaQrVariant,
} from '@/lib/presencial/mesa-qr-item-build'

export type SalaoComandaExtra = MesaQrExtra & {
  kind?: string | null
  isOutOfStock?: boolean
  chargeEvenIfIncluded?: boolean
}

export type SalaoComandaProduct = {
  id: string
  name: string
  price: number
  isBuildYourOwn: boolean
  buildYourOwnBasePrice?: number | null
  buildYourOwnMinRecheios?: number | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  buildYourOwnCustomGroups?: unknown
  variants: MesaQrVariant[]
  extras: SalaoComandaExtra[]
}

export type SalaoComandaItemSelection = {
  quantity: number
  variantIds?: string[]
  extraIds?: string[]
  notes?: string | null
}

type BuildGroupConfig = {
  key: string
  name: string
  minRequired?: number | null
  maxIncluded?: number | null
  pricePerExtra?: number | null
  selectionType?: 'CHECKBOX' | 'RADIO' | 'QUANTITY'
  pricingMode?: ComplementPricingMode
  priceTiers?: ComplementPriceTier[]
}

function parseBuildGroups(raw: unknown): BuildGroupConfig[] {
  if (!Array.isArray(raw)) return []
  const out: BuildGroupConfig[] = []
  for (let index = 0; index < raw.length; index++) {
    const row = raw[index] as Record<string, unknown>
    const key = String(row?.key || '')
    if (!key) continue
    const selectionType: BuildGroupConfig['selectionType'] =
      row?.selectionType === 'QUANTITY'
        ? 'QUANTITY'
        : row?.selectionType === 'RADIO'
          ? 'RADIO'
          : 'CHECKBOX'
    out.push({
      key,
      name: String(row?.name || `Grupo ${index + 1}`),
      minRequired: row?.minRequired != null ? Number(row.minRequired) : null,
      maxIncluded: row?.maxIncluded != null ? Number(row.maxIncluded) : null,
      pricePerExtra: row?.pricePerExtra != null ? Number(row.pricePerExtra) : null,
      selectionType,
      pricingMode: normalizeComplementPricingMode(row?.pricingMode),
      priceTiers: parseComplementPriceTiers(row?.priceTiers),
    })
  }
  return out
}

function getBasePrice(product: SalaoComandaProduct): number {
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

function applyIncludedExtrasPricing<
  T extends { name: string; price: number; chargeEvenIfIncluded?: boolean },
>(
  rawExtras: T[],
  maxIncluded?: number | null,
  pricePerExtra?: number | null
): T[] {
  if (maxIncluded == null || maxIncluded < 0) return rawExtras.map((e) => ({ ...e }))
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

function priceCustomGroup(
  group: BuildGroupConfig,
  extras: Array<{
    extraId: string
    name: string
    price: number
    chargeEvenIfIncluded?: boolean
    quantity?: number
  }>
): number {
  if (group.pricingMode === 'TIERED' && group.priceTiers && group.priceTiers.length > 0) {
    const selectedCount = extras.reduce((sum, e) => sum + Math.max(1, e.quantity ?? 1), 0)
    return tieredPriceForSelectionCount(selectedCount, group.priceTiers)
  }
  const expanded = extras.flatMap((e) =>
    Array.from({ length: Math.max(1, e.quantity ?? 1) }, () => ({
      name: e.name,
      price: e.price || 0,
      chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
    }))
  )
  return applyIncludedExtrasPricing(expanded, group.maxIncluded, group.pricePerExtra).reduce(
    (s, e) => s + e.price,
    0
  )
}

function extraCounts(extraIds: string[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const id of extraIds) {
    map.set(id, (map.get(id) ?? 0) + 1)
  }
  return map
}

function buildByoLine(
  product: SalaoComandaProduct,
  selection: SalaoComandaItemSelection
): MesaQrBuiltItem {
  const counts = extraCounts(selection.extraIds ?? [])
  const groups = parseBuildGroups(product.buildYourOwnCustomGroups)
  const parts: string[] = []

  const recheios = product.extras.filter((e) => e.kind === 'RECHEIO' || !e.kind)
  const adicionais = product.extras.filter((e) => e.kind === 'EXTRA')

  const selectedRecheios = recheios
    .filter((e) => (counts.get(e.id) ?? 0) > 0)
    .flatMap((e) =>
      Array.from({ length: counts.get(e.id) ?? 0 }, () => ({
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
      }))
    )

  const minRecheios = product.buildYourOwnMinRecheios ?? null
  const effectiveMin = Math.min(
    minRecheios ?? 1,
    recheios.filter((e) => !e.isOutOfStock).length
  )
  if (selectedRecheios.length < effectiveMin) {
    throw new Error(`Escolha pelo menos ${effectiveMin} opção(ões)`)
  }

  const pricedRecheios = applyIncludedExtrasPricing(
    selectedRecheios,
    product.buildYourOwnMaxRecheiosIncluded,
    product.buildYourOwnPricePerExtraRecheio
  )
  for (const r of pricedRecheios) parts.push(r.name)

  const selectedAdicionais = adicionais
    .filter((e) => (counts.get(e.id) ?? 0) > 0)
    .flatMap((e) =>
      Array.from({ length: counts.get(e.id) ?? 0 }, () => ({
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
      }))
    )
  const pricedAdicionais = applyIncludedExtrasPricing(
    selectedAdicionais,
    product.buildYourOwnMaxExtrasIncluded,
    product.buildYourOwnPricePerExtraAdicional
  )
  for (const a of pricedAdicionais) parts.push(a.name)

  let unitPrice = getBasePrice(product)
  unitPrice += pricedRecheios.reduce((s, e) => s + e.price, 0)
  unitPrice += pricedAdicionais.reduce((s, e) => s + e.price, 0)

  for (const group of groups) {
    const groupItems = product.extras.filter(
      (e) => e.kind === 'GROUP' && e.groupKey === group.key && (counts.get(e.id) ?? 0) > 0
    )
    const minRequired = group.minRequired != null && group.minRequired > 0 ? group.minRequired : 0
    if (minRequired > 0 && groupItems.length < Math.min(minRequired, groupItems.length)) {
      throw new Error(`Escolha pelo menos ${minRequired} em "${group.name}"`)
    }
    const priced = priceCustomGroup(
      group,
      groupItems.map((e) => ({
        extraId: e.id,
        name: e.name,
        price: e.price || 0,
        chargeEvenIfIncluded: Boolean(e.chargeEvenIfIncluded),
        quantity: group.selectionType === 'QUANTITY' ? counts.get(e.id) ?? 1 : 1,
      }))
    )
    unitPrice += priced
    for (const e of groupItems) parts.push(e.name)
  }

  const userNotes = selection.notes?.trim() || ''
  let notes: string | null = null
  if (parts.length && userNotes) notes = `${parts.join(' · ')} — Obs.: ${userNotes}`
  else if (parts.length) notes = parts.join(' · ')
  else if (userNotes) notes = userNotes

  const qty = selection.quantity
  return {
    unitPrice: Math.round(unitPrice * 100) / 100,
    totalPrice: Math.round(unitPrice * qty * 100) / 100,
    notes: notes ? notes.slice(0, 300) : null,
  }
}

export function buildSalaoComandaLine(
  product: SalaoComandaProduct,
  selection: SalaoComandaItemSelection
): MesaQrBuiltItem {
  if (product.isBuildYourOwn) {
    return buildByoLine(product, selection)
  }

  const forBuild: MesaQrProductForBuild = {
    id: product.id,
    name: product.name,
    price: product.price,
    variants: product.variants,
    extras: product.extras,
  }

  if (mesaQrHasComplexGroupPricing(forBuild)) {
    throw new Error('Grupo com quantidade múltipla — selecione no máximo uma opção por grupo')
  }

  return buildMesaQrComandaItem(forBuild, {
    productId: product.id,
    quantity: selection.quantity,
    variantIds: selection.variantIds,
    extraIds: selection.extraIds,
    notes: selection.notes,
  })
}
