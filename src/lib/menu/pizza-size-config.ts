/**
 * Configuração de tamanhos de pizza (aba Tamanhos do editor) — salva em Category.defaultOptionGroups.
 */

import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import { normalizeSizeKey } from '@/lib/menu/pizza-public-menu'

export const PIZZA_SIZES_GROUP_KEY = '__pizza_sizes__'

export type PizzaSizeRow = {
  id: string
  pdvCode: string
  name: string
  /** Qtd. pedaços (texto livre, ex.: "6") */
  sliceCount: string
  /** Sabores permitidos neste tamanho (ex.: [1] ou [1, 2]) */
  allowedFlavorCounts: number[]
  status: 'ACTIVE' | 'INACTIVE'
  order: number
  /** Foto exibida no cardápio para este tamanho */
  image?: string | null
}

const SLICE_DEFAULTS: Record<string, string> = {
  pequena: '1',
  media: '6',
  média: '6',
  grande: '8',
  gigante: '12',
  familia: '12',
  família: '12',
}

function defaultAllowedCounts(
  sizeName: string,
  category?: { pizzaMultiFlavorEnabled?: boolean; pizzaMultiFlavorMaxSlots?: number | null }
): number[] {
  const key = normalizeSizeKey(sizeName)
  if (key === 'pequena') return [1]
  if (!category?.pizzaMultiFlavorEnabled) return [1]
  const max = Math.min(3, Math.max(2, Number(category.pizzaMultiFlavorMaxSlots ?? 2)))
  if (max >= 3) return [1, 2, 3]
  return [1, 2]
}

export function defaultPizzaSizeRow(
  name: string,
  order: number,
  category?: { pizzaMultiFlavorEnabled?: boolean; pizzaMultiFlavorMaxSlots?: number | null }
): PizzaSizeRow {
  const key = normalizeSizeKey(name)
  return {
    id: `size-${key || order}`,
    pdvCode: '',
    name,
    sliceCount: SLICE_DEFAULTS[key] ?? '',
    allowedFlavorCounts: defaultAllowedCounts(name, category),
    status: 'ACTIVE',
    order,
    image: null,
  }
}

function isPizzaSizesGroup(g: StoredOptionGroup): boolean {
  return g.key === PIZZA_SIZES_GROUP_KEY
}

export function parsePizzaSizesFromGroups(
  groups: unknown,
  options?: {
    fallbackSizeNames?: string[]
    category?: { pizzaMultiFlavorEnabled?: boolean; pizzaMultiFlavorMaxSlots?: number | null }
  }
): PizzaSizeRow[] {
  const list = Array.isArray(groups) ? (groups as StoredOptionGroup[]) : []
  const group = list.find(isPizzaSizesGroup)
  const raw = (group as StoredOptionGroup & { pizzaSizeItems?: unknown })?.pizzaSizeItems

  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .map((item, index) => {
        const row = item as Partial<PizzaSizeRow>
        const name = typeof row.name === 'string' ? row.name.trim() : ''
        if (!name) return null
        const counts = Array.isArray(row.allowedFlavorCounts)
          ? row.allowedFlavorCounts.filter((n) => typeof n === 'number' && n >= 1 && n <= 8)
          : defaultAllowedCounts(name, options?.category)
        const mapped: PizzaSizeRow = {
          id: typeof row.id === 'string' ? row.id : `size-${index}`,
          pdvCode: typeof row.pdvCode === 'string' ? row.pdvCode : '',
          name,
          sliceCount: typeof row.sliceCount === 'string' ? row.sliceCount : '',
          allowedFlavorCounts: counts.length > 0 ? [...new Set(counts)].sort((a, b) => a - b) : [1],
          status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          order: typeof row.order === 'number' ? row.order : index,
          image: typeof row.image === 'string' && row.image.trim() ? row.image.trim() : null,
        }
        return mapped
      })
      .filter((r): r is PizzaSizeRow => r !== null)
      .sort((a, b) => a.order - b.order)
  }

  const names = options?.fallbackSizeNames ?? []
  return names.map((name, i) => defaultPizzaSizeRow(name, i, options?.category))
}

export function mergePizzaSizesGroup(
  existing: StoredOptionGroup[],
  sizes: PizzaSizeRow[]
): StoredOptionGroup[] {
  const without = existing.filter((g) => !isPizzaSizesGroup(g))
  const normalized = sizes
    .map((s, index) => ({
      ...s,
      name: s.name.trim(),
      order: index,
      allowedFlavorCounts:
        s.allowedFlavorCounts.length > 0
          ? [...new Set(s.allowedFlavorCounts)].sort((a, b) => a - b)
          : [1],
    }))
    .filter((s) => s.name.length > 0)

  const group: StoredOptionGroup & { pizzaSizeItems: PizzaSizeRow[] } = {
    key: PIZZA_SIZES_GROUP_KEY,
    name: 'Tamanhos',
    selectionType: 'RADIO',
    minRequired: 1,
    maxAllowed: 1,
    order: 0,
    pizzaSizeItems: normalized,
  }

  return [group, ...without]
}

/** Tamanhos ativos para variantes / cardápio */
export function activePizzaSizeNames(sizes: PizzaSizeRow[]): string[] {
  return sizes.filter((s) => s.status === 'ACTIVE' && s.name.trim()).map((s) => s.name.trim())
}

/** Máximo de sabores permitido neste tamanho (teto 3 no app) */
export function maxFlavorSlotsFromSizeRow(
  sizeName: string,
  sizes: PizzaSizeRow[] | null | undefined,
  category: { pizzaMultiFlavorEnabled?: boolean; pizzaMultiFlavorMaxSlots?: number | null }
): 1 | 2 | 3 {
  const row = sizes?.find((s) => normalizeSizeKey(s.name) === normalizeSizeKey(sizeName))
  if (row?.allowedFlavorCounts?.length) {
    const max = Math.max(...row.allowedFlavorCounts)
    if (max >= 3) return 3
    if (max >= 2) return 2
    return 1
  }
  if (!category.pizzaMultiFlavorEnabled) return 1
  const key = normalizeSizeKey(sizeName)
  if (key === 'pequena') return 1
  const raw = Number(category.pizzaMultiFlavorMaxSlots ?? 2)
  if (raw >= 3) return 3
  if (raw >= 2) return 2
  return 1
}

/** Exibe modal 1/2/3 sabores quando o tamanho permite mais de uma opção */
export function sizeAllowsFlavorChoice(
  sizeName: string,
  sizes: PizzaSizeRow[] | null | undefined
): boolean {
  const row = sizes?.find((s) => normalizeSizeKey(s.name) === normalizeSizeKey(sizeName))
  if (row?.allowedFlavorCounts?.length) {
    return row.allowedFlavorCounts.some((n) => n >= 2)
  }
  return false
}

export function pizzaSizeDetailLinesFromRow(row: PizzaSizeRow, maxSlots: number): string[] {
  const slices = row.sliceCount.trim()
  const line1 = slices ? `${slices} Pedaço${slices === '1' ? '' : 's'}` : ''
  const counts = row.allowedFlavorCounts.filter((n) => n >= 1 && n <= maxSlots)
  const min = counts.length ? Math.min(...counts) : 1
  const max = counts.length ? Math.max(...counts) : maxSlots
  let line2 = 'Escolha 1 sabor'
  if (max >= 3) line2 = 'Escolha até 3 sabores'
  else if (max >= 2 && min === 1) line2 = 'Escolha 1 ou 2 sabores'
  else if (max >= 2) line2 = 'Escolha 2 sabores'
  return line1 ? [line1, line2] : [line2]
}
