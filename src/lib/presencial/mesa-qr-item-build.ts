export type MesaQrVariant = {
  id: string
  name: string
  price: number
  variantGroup?: string | null
}

export type MesaQrExtra = {
  id: string
  name: string
  price: number
  kind?: string | null
  groupKey?: string | null
  maxQuantity?: number | null
}

export type MesaQrProductForBuild = {
  id: string
  name: string
  price: number
  variants: MesaQrVariant[]
  extras: MesaQrExtra[]
}

export type MesaQrItemSelection = {
  productId: string
  quantity: number
  variantIds?: string[]
  extraIds?: string[]
  notes?: string | null
}

export type MesaQrBuiltItem = {
  unitPrice: number
  totalPrice: number
  notes: string | null
}

function groupVariants(variants: MesaQrVariant[]): Map<string, MesaQrVariant[]> {
  const map = new Map<string, MesaQrVariant[]>()
  for (const v of variants) {
    const key = v.variantGroup?.trim() || '__default__'
    const list = map.get(key) ?? []
    list.push(v)
    map.set(key, list)
  }
  return map
}

function extrasByGroupKey(extras: MesaQrExtra[]): Map<string, MesaQrExtra[]> {
  const map = new Map<string, MesaQrExtra[]>()
  for (const e of extras) {
    if (e.kind !== 'GROUP') continue
    const key = e.groupKey?.trim() || e.id
    const list = map.get(key) ?? []
    list.push(e)
    map.set(key, list)
  }
  return map
}

export function mesaQrHasComplexGroupPricing(product: MesaQrProductForBuild): boolean {
  return product.extras.some((e) => e.kind === 'GROUP' && (e.maxQuantity ?? 0) > 1)
}

export function validateMesaQrItemSelection(
  product: MesaQrProductForBuild,
  selection: MesaQrItemSelection
): string | null {
  const variantIds = selection.variantIds ?? []
  const extraIds = selection.extraIds ?? []

  if (product.variants.length > 0) {
    const groups = groupVariants(product.variants)
    for (const [, list] of groups) {
      const picked = list.filter((v) => variantIds.includes(v.id))
      if (picked.length !== 1) {
        return `Escolha uma opção em "${list[0]?.variantGroup || product.name}"`
      }
    }
    const validIds = new Set(product.variants.map((v) => v.id))
    if (variantIds.some((id) => !validIds.has(id))) return 'Variação inválida'
  }

  const simpleExtras = product.extras.filter((e) => e.kind !== 'GROUP')
  const groupMap = extrasByGroupKey(product.extras)

  for (const id of extraIds) {
    const found =
      simpleExtras.find((e) => e.id === id) ||
      [...groupMap.values()].flat().find((e) => e.id === id)
    if (!found) return 'Complemento inválido'
  }

  for (const [, list] of groupMap) {
    const picked = list.filter((e) => extraIds.includes(e.id))
    if (picked.length > 1) return `Escolha apenas uma opção no grupo`
  }

  return null
}

export function buildMesaQrComandaItem(
  product: MesaQrProductForBuild,
  selection: MesaQrItemSelection
): MesaQrBuiltItem {
  const err = validateMesaQrItemSelection(product, selection)
  if (err) throw new Error(err)

  const variantIds = selection.variantIds ?? []
  const extraIds = new Set(selection.extraIds ?? [])
  const qty = selection.quantity

  let unitPrice = product.price
  const parts: string[] = []

  for (const v of product.variants.filter((x) => variantIds.includes(x.id))) {
    unitPrice += v.price
    parts.push(v.name)
  }

  for (const e of product.extras.filter((x) => extraIds.has(x.id))) {
    unitPrice += e.price
    parts.push(e.name)
  }

  const userNotes = selection.notes?.trim() || ''
  let notes: string | null = null
  if (parts.length && userNotes) notes = `${parts.join(' · ')} — Obs.: ${userNotes}`
  else if (parts.length) notes = parts.join(' · ')
  else if (userNotes) notes = userNotes

  return {
    unitPrice,
    totalPrice: unitPrice * qty,
    notes: notes ? notes.slice(0, 300) : null,
  }
}
