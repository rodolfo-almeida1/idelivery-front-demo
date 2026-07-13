import type { MenuComplementLibraryGroup } from '@/lib/menu/menu-complement-library'
import {
  normalizeComplementPricingMode,
  parseComplementPriceTiers,
  type ComplementPricingMode,
  type ComplementPriceTier,
} from '@/lib/menu/complement-pricing'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import { parseProductEditorMeta } from '@/lib/menu/product-editor-meta'
import {
  getProductOptionGroups,
  normalizeOptionGroupKey,
  parseStoredOptionGroups,
} from '@/lib/menu/normalize-option-groups'

export type ProductComplementGroupInput = {
  tags?: string[] | null
  isFeatured?: boolean | null
  buildYourOwnCustomGroups?: unknown
}

/** Converte grupo da biblioteca para JSON salvo no produto (cardápio público). */
export function libraryGroupToProductStoredGroup(
  group: MenuComplementLibraryGroup,
  order: number
): StoredOptionGroup & { libraryGroupId?: string; pricingMode?: ComplementPricingMode; priceTiers?: ComplementPriceTier[] } {
  return {
    key: group.key,
    name: group.name,
    selectionType: group.selectionType,
    minRequired: group.minRequired ?? 0,
    maxAllowed: group.maxAllowed ?? null,
    includedCount: group.includedCount ?? 0,
    maxIncluded: group.includedCount ?? 0,
    allowExtra: group.allowExtra ?? false,
    maxExtraCount: group.maxExtraCount ?? null,
    extraUnitPrice: group.extraUnitPrice ?? null,
    pricePerExtra: group.extraUnitPrice ?? null,
    autoAdvance: group.autoAdvance ?? false,
    showPriceOnlyAfterIncluded: group.showPriceOnlyAfterIncluded ?? false,
    order,
    libraryGroupId: group.id,
    pricingMode: group.pricingMode ?? 'PER_ITEM',
    priceTiers: group.priceTiers ?? [],
  }
}

export function buildStoredGroupsFromLibrary(
  groupIds: string[],
  library: MenuComplementLibraryGroup[]
): StoredOptionGroup[] {
  const libraryById = new Map(library.map((g) => [g.id, g]))
  const out: StoredOptionGroup[] = []
  let order = 0
  for (const id of groupIds) {
    const lib = libraryById.get(id)
    if (!lib || lib.status === 'INACTIVE') continue
    out.push(libraryGroupToProductStoredGroup(lib, order++))
  }
  return out
}

/**
 * Garante buildYourOwnCustomGroups quando o produto só tem tags __complement_lib__
 * (corrige cadastros antigos que sincronizaram extras mas não o JSON do produto).
 */
export function ensureProductComplementGroups<T extends ProductComplementGroupInput>(
  product: T,
  library: MenuComplementLibraryGroup[]
): T & { buildYourOwnCustomGroups: StoredOptionGroup[] } {
  const existing = parseStoredOptionGroups(product.buildYourOwnCustomGroups)
  if (existing.length > 0) {
    return { ...product, buildYourOwnCustomGroups: product.buildYourOwnCustomGroups as StoredOptionGroup[] }
  }

  const meta = parseProductEditorMeta(product.tags ?? [], Boolean(product.isFeatured))
  if (meta.complementGroupIds.length === 0) {
    return { ...product, buildYourOwnCustomGroups: [] }
  }

  const rebuilt = buildStoredGroupsFromLibrary(meta.complementGroupIds, library)
  return { ...product, buildYourOwnCustomGroups: rebuilt }
}

/** Para páginas que já têm grupos resolvidos via getProductOptionGroups. */
export function resolveProductGroupsForPublicMenu(
  product: ProductComplementGroupInput,
  library: MenuComplementLibraryGroup[]
) {
  const enriched = ensureProductComplementGroups(product, library)
  return getProductOptionGroups(enriched)
}

type ProductExtraImageInput = {
  name: string
  groupKey?: string | null
  kind?: string | null
  imageUrl?: string | null
}

function buildComplementOptionImageLookup(
  library: MenuComplementLibraryGroup[]
): Map<string, string> {
  const map = new Map<string, string>()
  for (const g of library) {
    if (g.status === 'INACTIVE') continue
    const keyNorm = normalizeOptionGroupKey(g.key)
    for (const item of g.items) {
      const url = item.imageUrl?.trim()
      if (!url) continue
      map.set(`${keyNorm}::${item.name.trim().toLowerCase()}`, url)
    }
  }
  return map
}

/**
 * Anexa `imageUrl` nos extras GROUP do produto quando a biblioteca tem foto para o mesmo grupo/nome.
 * Sem imagem na biblioteca, o extra permanece igual (cardápio público não mostra placeholder).
 */
export function enrichProductExtrasWithComplementLibrary<
  T extends { extras: ProductExtraImageInput[] },
>(product: T, library: MenuComplementLibraryGroup[]): T {
  const lookup = buildComplementOptionImageLookup(library)
  if (lookup.size === 0) return product

  let changed = false
  const extras = product.extras.map((e) => {
    if (e.kind !== 'GROUP' || !e.groupKey) return e
    const url = lookup.get(
      `${normalizeOptionGroupKey(e.groupKey)}::${String(e.name || '').trim().toLowerCase()}`
    )
    if (!url || e.imageUrl === url) return e
    changed = true
    return { ...e, imageUrl: url }
  })

  return changed ? { ...product, extras } : product
}

/** Grupos da biblioteca + fotos nos extras para o cardápio público. */
export function prepareProductForPublicMenu<T extends ProductComplementGroupInput & { extras: ProductExtraImageInput[] }>(
  product: T,
  library: MenuComplementLibraryGroup[]
): T & { buildYourOwnCustomGroups: StoredOptionGroup[] } {
  const withGroups = ensureProductComplementGroups(product, library)
  return enrichProductExtrasWithComplementLibrary(withGroups, library)
}
