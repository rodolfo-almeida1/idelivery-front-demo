/**
 * Complementos da pizza por tamanho (aba Complementos) — salvo em Category.defaultOptionGroups.
 */

import type { MenuComplementLibraryGroup } from '@/lib/menu/menu-complement-library'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import { PIZZA_SIZES_GROUP_KEY } from '@/lib/menu/pizza-size-config'

export const PIZZA_COMPLEMENTS_META_KEY = '__pizza_complements__'

export type PizzaComplementSection = {
  /** 'ALL' = para todos os tamanhos; caso contrário, nome do tamanho */
  scope: 'ALL' | string
  groupIds: string[]
}

export type StoredOptionGroupWithPizzaMeta = StoredOptionGroup & {
  libraryGroupId?: string
  pizzaSizeScopes?: string[]
}

export function sectionTitle(scope: PizzaComplementSection['scope']): string {
  if (scope === 'ALL') return 'Para todos os tamanhos'
  return `Apenas para: ${scope}`
}

export function defaultPizzaComplementSections(activeSizeNames: string[]): PizzaComplementSection[] {
  return [
    { scope: 'ALL', groupIds: [] },
    ...activeSizeNames.map((name) => ({ scope: name, groupIds: [] as string[] })),
  ]
}

export function parsePizzaComplementSections(
  groups: unknown,
  activeSizeNames: string[]
): PizzaComplementSection[] {
  const list = Array.isArray(groups) ? groups : []
  const meta = list.find(
    (g) => (g as StoredOptionGroup)?.key === PIZZA_COMPLEMENTS_META_KEY
  ) as (StoredOptionGroup & { pizzaComplementSections?: unknown }) | undefined

  const raw = meta?.pizzaComplementSections
  if (Array.isArray(raw) && raw.length > 0) {
    const parsed = raw
      .map((row) => {
        const r = row as Partial<PizzaComplementSection>
        const scope = r.scope === 'ALL' ? 'ALL' : typeof r.scope === 'string' ? r.scope.trim() : ''
        if (!scope) return null
        const groupIds = Array.isArray(r.groupIds)
          ? r.groupIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : []
        return { scope: scope as PizzaComplementSection['scope'], groupIds }
      })
      .filter((s): s is PizzaComplementSection => s !== null)

    const defaults = defaultPizzaComplementSections(activeSizeNames)
    const byScope = new Map(parsed.map((s) => [s.scope, s]))
    return defaults.map((d) => byScope.get(d.scope) ?? d)
  }

  return defaultPizzaComplementSections(activeSizeNames)
}

export function mergePizzaComplementMetaGroup(
  existing: StoredOptionGroup[],
  sections: PizzaComplementSection[]
): StoredOptionGroup[] {
  const without = existing.filter((g) => g.key !== PIZZA_COMPLEMENTS_META_KEY)
  const meta: StoredOptionGroup & { pizzaComplementSections: PizzaComplementSection[] } = {
    key: PIZZA_COMPLEMENTS_META_KEY,
    name: 'Complementos pizza',
    selectionType: 'CHECKBOX',
    minRequired: 0,
    maxAllowed: null,
    order: 0,
    pizzaComplementSections: sections.map((s) => ({
      scope: s.scope,
      groupIds: [...s.groupIds],
    })),
  }
  return [meta, ...without]
}

export function libraryGroupToStoredOptionGroup(
  group: MenuComplementLibraryGroup,
  pizzaSizeScopes: string[],
  order: number
): StoredOptionGroupWithPizzaMeta {
  return {
    key: group.key,
    name: group.name,
    selectionType: group.selectionType,
    minRequired: group.minRequired ?? 0,
    maxAllowed: group.maxAllowed ?? null,
    includedCount: group.includedCount ?? 0,
    allowExtra: group.allowExtra ?? false,
    maxExtraCount: group.maxExtraCount ?? null,
    extraUnitPrice: group.extraUnitPrice ?? null,
    autoAdvance: group.autoAdvance ?? false,
    showPriceOnlyAfterIncluded: group.showPriceOnlyAfterIncluded ?? false,
    order,
    placeholderItems: group.items.map((i) => i.name),
    libraryGroupId: group.id,
    pizzaSizeScopes: [...new Set(pizzaSizeScopes)],
    pricingMode: group.pricingMode ?? 'PER_ITEM',
    priceTiers: group.priceTiers ?? [],
  }
}

/** Mescla escopos quando o mesmo complemento aparece em várias seções */
export function buildAssignedGroupsFromSections(
  sections: PizzaComplementSection[],
  library: MenuComplementLibraryGroup[]
): StoredOptionGroupWithPizzaMeta[] {
  const scopeByGroupId = new Map<string, Set<string>>()
  for (const section of sections) {
    for (const groupId of section.groupIds) {
      if (!scopeByGroupId.has(groupId)) scopeByGroupId.set(groupId, new Set())
      scopeByGroupId.get(groupId)!.add(section.scope)
    }
  }

  const libraryById = new Map(library.map((g) => [g.id, g]))
  const out: StoredOptionGroupWithPizzaMeta[] = []
  let order = 10

  for (const [groupId, scopes] of scopeByGroupId) {
    const lib = libraryById.get(groupId)
    if (!lib || lib.status === 'INACTIVE') continue
    out.push(libraryGroupToStoredOptionGroup(lib, [...scopes], order++))
  }

  return out
}

export function rebuildCategoryOptionGroupsWithPizzaComplements(
  existing: StoredOptionGroup[],
  sections: PizzaComplementSection[],
  library: MenuComplementLibraryGroup[]
): StoredOptionGroup[] {
  const withMeta = mergePizzaComplementMetaGroup(existing, sections)
  const preserved = withMeta.filter((g) => {
    if (g.key === PIZZA_COMPLEMENTS_META_KEY || g.key === PIZZA_SIZES_GROUP_KEY) return true
    if (g.key === 'borda' || g.key === 'massa') return true
    const meta = g as StoredOptionGroupWithPizzaMeta
    return !meta.libraryGroupId
  })

  const assigned = buildAssignedGroupsFromSections(sections, library)
  return [...preserved, ...assigned]
}

export function filterCategoryDefaultsForPizzaSize(
  categoryDefaults: unknown,
  sizeName: string | null | undefined
): unknown {
  if (!Array.isArray(categoryDefaults)) return categoryDefaults
  const size = sizeName?.trim() || null

  return categoryDefaults.filter((raw) => {
    const g = raw as StoredOptionGroupWithPizzaMeta
    if (g.key === PIZZA_COMPLEMENTS_META_KEY || g.key === PIZZA_SIZES_GROUP_KEY) return false
    const scopes = g.pizzaSizeScopes
    if (!scopes || scopes.length === 0) return true
    if (!size) return scopes.includes('ALL')
    return scopes.includes('ALL') || scopes.includes(size)
  })
}
