/**
 * Bordas, massas e complementos de pizza (abas do editor) — salvo em Category.defaultOptionGroups.
 */

import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import { formatNumberToMoneyMask } from '@/lib/utils/currency-input-mask'

export type PizzaOptionRow = {
  id: string
  name: string
  price: number
  status: 'ACTIVE' | 'INACTIVE'
  order: number
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

export function parsePizzaOptionItemsFromGroup(group: StoredOptionGroup | undefined): PizzaOptionRow[] {
  const raw = (group as StoredOptionGroup & { pizzaOptionItems?: unknown })?.pizzaOptionItems
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .map((item: Partial<PizzaOptionRow>, index: number) => {
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!name) return null
        const price = Number(item.price)
        return {
          id: typeof item.id === 'string' ? item.id : `opt-${index}`,
          name,
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          status: item.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          order: typeof item.order === 'number' ? item.order : index,
        }
      })
      .filter((r): r is PizzaOptionRow => r !== null)
      .sort((a, b) => a.order - b.order)
  }

  const names = group?.placeholderItems ?? []
  return names.map((name, index) => ({
    id: `opt-${normalizeName(name) || index}`,
    name: name.trim(),
    price: 0,
    status: 'ACTIVE' as const,
    order: index,
  }))
}

export function mergePizzaOptionItemsGroup(
  groups: StoredOptionGroup[],
  groupKey: string,
  items: PizzaOptionRow[],
  meta: { title: string }
): StoredOptionGroup[] {
  const activeNames = items
    .filter((i) => i.status === 'ACTIVE' && i.name.trim())
    .map((i) => i.name.trim())

  const newGroup: StoredOptionGroup & { pizzaOptionItems: PizzaOptionRow[] } = {
    key: groupKey,
    name: meta.title,
    selectionType: 'CHECKBOX',
    minRequired: 0,
    maxAllowed: 1,
    includedCount: 0,
    order: 0,
    placeholderItems: activeNames,
    pizzaOptionItems: items.map((item, index) => ({
      ...item,
      order: index,
    })),
  }

  const idx = groups.findIndex((g) => g.key === groupKey)
  if (idx >= 0) {
    newGroup.order = groups[idx].order ?? idx
    newGroup.selectionType = groups[idx].selectionType ?? newGroup.selectionType
    newGroup.minRequired = groups[idx].minRequired ?? newGroup.minRequired
    newGroup.maxAllowed = groups[idx].maxAllowed ?? newGroup.maxAllowed
    return groups.map((g, i) => (i === idx ? { ...g, ...newGroup } : g))
  }

  newGroup.order = groups.length
  return [...groups, newGroup]
}

export function pizzaOptionRowToDisplay(row: PizzaOptionRow): {
  id: string
  name: string
  price: string
  status: 'ACTIVE' | 'INACTIVE'
} {
  return {
    id: row.id,
    name: row.name,
    price: formatNumberToMoneyMask(row.price),
    status: row.status,
  }
}

export type ProductExtraForPizzaOption = {
  name: string
  price: number
  groupKey: string | null
  kind: string | null
  isActive: boolean
}

/** Bordas/massas cadastradas nos produtos antes do editor (ProductExtra GROUP). */
export function collectPizzaOptionsFromProductExtras(
  products: Array<{ extras: ProductExtraForPizzaOption[] }>,
  groupKey: string
): PizzaOptionRow[] {
  const keyNorm = normalizeName(groupKey)
  const byName = new Map<string, PizzaOptionRow>()
  let order = 0

  for (const product of products) {
    for (const e of product.extras) {
      if (e.kind !== 'GROUP') continue
      if (normalizeName(e.groupKey || '') !== keyNorm) continue
      const name = e.name.trim()
      if (!name) continue
      const nameKey = normalizeName(name)
      const price = Number(e.price)
      const row: PizzaOptionRow = {
        id: `legacy-${groupKey}-${nameKey}`,
        name,
        price: Number.isFinite(price) && price >= 0 ? price : 0,
        status: e.isActive ? 'ACTIVE' : 'INACTIVE',
        order: order++,
      }
      const prev = byName.get(nameKey)
      if (!prev || (prev.status === 'INACTIVE' && row.status === 'ACTIVE')) {
        byName.set(nameKey, row)
      }
    }
  }

  return [...byName.values()].sort((a, b) => a.order - b.order)
}

export function mergePizzaOptionRows(
  fromCategory: PizzaOptionRow[],
  fromExtras: PizzaOptionRow[]
): PizzaOptionRow[] {
  const byName = new Map<string, PizzaOptionRow>()
  for (const item of fromCategory) {
    if (item.name?.trim()) byName.set(normalizeName(item.name), item)
  }
  for (const item of fromExtras) {
    const k = normalizeName(item.name)
    if (!byName.has(k)) byName.set(k, item)
  }
  return [...byName.values()].map((item, index) => ({ ...item, order: index }))
}

export { normalizeName as normalizePizzaOptionName }
