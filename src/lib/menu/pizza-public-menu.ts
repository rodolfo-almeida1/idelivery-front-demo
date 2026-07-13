/**
 * Cardápio público estilo Brendi: categorias pizza listam TAMANHOS (Pequena, Média…),
 * não cada sabor como item separado.
 */

import {
  inferMenuTemplateFromCategory,
  type MenuTemplateKey,
} from '@/lib/menu/menu-templates'
import { isPizzaSizeVariant } from '@/lib/menu/product-variant-groups'
import {
  maxFlavorSlotsFromSizeRow,
  parsePizzaSizesFromGroups,
  pizzaSizeDetailLinesFromRow,
  sizeAllowsFlavorChoice,
  type PizzaSizeRow,
} from '@/lib/menu/pizza-size-config'

export type PizzaPublicProduct = {
  id: string
  name: string
  description?: string | null
  image?: string | null
  price: number
  variants: Array<{
    id: string
    name: string
    price: number
    variantGroup?: string | null
  }>
}

export type PizzaPublicCategory = {
  id: string
  name: string
  menuTemplateKey?: string | null
  pizzaMultiFlavorEnabled?: boolean
  pizzaMultiFlavorMaxSlots?: number | null
  defaultOptionGroups?: unknown
  products: PizzaPublicProduct[]
}

export type PizzaSizeMenuItem = {
  /** Chave estável para React (nome do tamanho) */
  id: string
  sizeName: string
  variantId: string
  minPrice: number
  /** Linhas de detalhe (ex.: "1 Pedaço" + "Escolha 1 sabor") — estilo Brendi */
  detailLines: string[]
  maxFlavorSlots: number
  anchorProductId: string
  /** Foto do tamanho no cardápio (configurada na aba Fotos) */
  image?: string | null
}

const SIZE_ORDER = ['pequena', 'media', 'média', 'grande', 'gigante', 'familia', 'família']

const SIZE_META: Record<
  string,
  { slices: string; flavorHint: (max: number) => string; /** Teto de sabores neste tamanho (ex.: pequena = 1) */ maxFlavorCap?: 1 }
> = {
  pequena: {
    slices: '1 Pedaço',
    flavorHint: () => 'Escolha 1 sabor',
    maxFlavorCap: 1,
  },
  media: {
    slices: '6 Pedaços',
    flavorHint: (max) => (max >= 2 ? 'Escolha 1 ou 2 sabores' : 'Escolha 1 sabor'),
  },
  média: {
    slices: '6 Pedaços',
    flavorHint: (max) => (max >= 2 ? 'Escolha 1 ou 2 sabores' : 'Escolha 1 sabor'),
  },
  grande: {
    slices: '8 Pedaços',
    flavorHint: (max) => (max >= 2 ? 'Escolha 1 ou 2 sabores' : 'Escolha 1 sabor'),
  },
  gigante: {
    slices: '12 Pedaços',
    flavorHint: (max) => (max >= 3 ? 'Escolha até 3 sabores' : 'Escolha 1 ou 2 sabores'),
  },
}

export function normalizeSizeKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

function isSizeVariant(v: { variantGroup?: string | null; name: string }): boolean {
  return isPizzaSizeVariant(v)
}

export function isPizzaMenuTemplateKey(key: MenuTemplateKey | string | null | undefined): boolean {
  return key === 'pizza_single' || key === 'pizza_multi_2' || key === 'pizza_multi_3'
}

export function isPizzaPublicCategory(category: PizzaPublicCategory): boolean {
  const key =
    (category.menuTemplateKey as MenuTemplateKey | null) ||
    inferMenuTemplateFromCategory({
      name: category.name,
      pizzaMultiFlavorEnabled: category.pizzaMultiFlavorEnabled,
      pizzaMultiFlavorMaxSlots: category.pizzaMultiFlavorMaxSlots,
    })
  if (isPizzaMenuTemplateKey(key)) return true

  // Variações sem variantGroup (ex.: Cru/Frito) só viram "tamanhos" em categorias de pizza.
  const nameNorm = (category.name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  const explicitlyPizza =
    category.pizzaMultiFlavorEnabled === true || /pizza/.test(nameNorm)
  if (!explicitlyPizza) return false

  const withSizes = category.products.filter((p) =>
    (p.variants || []).some((v) => isSizeVariant(v))
  )
  return withSizes.length >= 1 && withSizes.length === category.products.length && category.products.length > 0
}

function sortSizeNames(names: string[]): string[] {
  return [...names].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(normalizeSizeKey(a))
    const ib = SIZE_ORDER.indexOf(normalizeSizeKey(b))
    if (ia >= 0 && ib >= 0) return ia - ib
    if (ia >= 0) return -1
    if (ib >= 0) return 1
    return a.localeCompare(b, 'pt-BR')
  })
}

function getCategorySizeRows(category: PizzaPublicCategory): PizzaSizeRow[] | null {
  const list = Array.isArray(category.defaultOptionGroups)
    ? (category.defaultOptionGroups as { key?: string; pizzaSizeItems?: unknown }[])
    : []
  const group = list.find((g) => g?.key === '__pizza_sizes__')
  if (!group || !Array.isArray(group.pizzaSizeItems) || group.pizzaSizeItems.length === 0) {
    return null
  }
  return parsePizzaSizesFromGroups(category.defaultOptionGroups, { category })
}

/** Quantos sabores o cliente pode escolher neste tamanho (respeita config da loja + regra pequena = 1). */
export function resolveMaxFlavorSlotsForSize(
  sizeName: string,
  category: PizzaPublicCategory
): 1 | 2 | 3 {
  const rows = getCategorySizeRows(category)
  if (rows?.length) {
    return maxFlavorSlotsFromSizeRow(sizeName, rows, category)
  }

  if (!category.pizzaMultiFlavorEnabled) return 1

  const key = normalizeSizeKey(sizeName)
  if (SIZE_META[key]?.maxFlavorCap === 1) return 1

  const raw = Number(category.pizzaMultiFlavorMaxSlots ?? 2)
  if (raw >= 3) return 3
  if (raw >= 2) return 2
  return 1
}

/** Modal “1 / 2 / 3 sabores” só quando este tamanho permite mais de um. */
export function needsPizzaFlavorCountModal(
  sizeItem: Pick<PizzaSizeMenuItem, 'maxFlavorSlots' | 'sizeName'>,
  category?: PizzaPublicCategory
): boolean {
  if (category) {
    const rows = getCategorySizeRows(category)
    if (rows?.length && sizeItem.sizeName) {
      return sizeAllowsFlavorChoice(sizeItem.sizeName, rows)
    }
  }
  return sizeItem.maxFlavorSlots >= 2
}

export function pizzaSizeDetailLines(sizeName: string, maxSlots: number): string[] {
  const key = normalizeSizeKey(sizeName)
  const meta = SIZE_META[key]
  if (meta) return [meta.slices, meta.flavorHint(maxSlots)]
  const slotsLabel =
    maxSlots >= 3 ? 'até 3 sabores' : maxSlots >= 2 ? '1 ou 2 sabores' : '1 sabor'
  return [`Escolha ${slotsLabel}`]
}

export function resolvePizzaAnchorProduct(category: PizzaPublicCategory): PizzaPublicProduct | null {
  if (category.products.length === 0) return null
  return (
    [...category.products].sort(
      (a, b) => (b.variants?.length ?? 0) - (a.variants?.length ?? 0)
    )[0] ?? category.products[0]
  )
}

export function buildPizzaSizeMenuItems(category: PizzaPublicCategory): PizzaSizeMenuItem[] {
  if (!isPizzaPublicCategory(category)) return []

  const anchor = resolvePizzaAnchorProduct(category)
  if (!anchor) return []

  const configured = getCategorySizeRows(category)
  const configuredActive = configured?.filter((s) => s.status === 'ACTIVE') ?? []

  const sizeNames = new Set<string>()
  if (configuredActive.length > 0) {
    for (const s of configuredActive) sizeNames.add(s.name.trim())
  } else {
    for (const p of category.products) {
      for (const v of p.variants || []) {
        if (isSizeVariant(v)) sizeNames.add(v.name.trim())
      }
    }
  }

  const orderedNames =
    configuredActive.length > 0
      ? configuredActive.map((s) => s.name.trim())
      : sortSizeNames([...sizeNames])

  return orderedNames.map((sizeName) => {
    let minPrice = Infinity
    let variantId = ''
    let anchorProductId = anchor.id

    for (const p of category.products) {
      const v = (p.variants || []).find((x) => isSizeVariant(x) && x.name.trim() === sizeName)
      if (!v) continue
      const total = Number(p.price || 0) + Number(v.price || 0)
      if (total < minPrice) {
        minPrice = total
        variantId = v.id
        anchorProductId = p.id
      }
    }

    const anchorVariant = (anchor.variants || []).find((v) => v.name.trim() === sizeName)
    if (!variantId && anchorVariant) {
      variantId = anchorVariant.id
      minPrice = Number(anchor.price || 0) + Number(anchorVariant.price || 0)
    }

    const maxSlots = resolveMaxFlavorSlotsForSize(sizeName, category)
    const sizeRow = configured?.find((s) => normalizeSizeKey(s.name) === normalizeSizeKey(sizeName))
    const detailLines = sizeRow
      ? pizzaSizeDetailLinesFromRow(sizeRow, maxSlots)
      : pizzaSizeDetailLines(sizeName, maxSlots)

    return {
      id: `size-${normalizeSizeKey(sizeName)}`,
      sizeName,
      variantId,
      minPrice: Number.isFinite(minPrice) ? minPrice : 0,
      detailLines,
      maxFlavorSlots: maxSlots,
      anchorProductId,
      image: sizeRow?.image ?? null,
    }
  })
}

export function findVariantIdForSize(product: PizzaPublicProduct, sizeName: string): string | null {
  const v = (product.variants || []).find((x) => isSizeVariant(x) && x.name.trim() === sizeName)
  return v?.id ?? null
}
