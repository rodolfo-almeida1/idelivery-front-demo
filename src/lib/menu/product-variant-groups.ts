/** Grupo de variação para modo de preparo (Cru / Frito) — não confundir com tamanho de pizza. */
export const VARIANT_GROUP_PREPARO = 'Preparo'

export const VARIANT_GROUP_TAMANHO = 'Tamanho'

const PREP_VARIANT_NAMES = new Set([
  'cru',
  'frito',
  'assado',
  'congelado',
  'pronto',
  'forno',
  'microondas',
])

const PIZZA_SIZE_NAMES = new Set([
  'pequena',
  'media',
  'média',
  'grande',
  'gigante',
  'familia',
  'família',
  'broto',
  'individual',
])

export function normalizeVariantNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

/**
 * Garante que Cru/Frito (e variações com atacado) não fiquem sem grupo —
 * evita o cardápio tratá-las como tamanhos de pizza.
 */
export function resolveVariantGroupForSave(
  name: string,
  variantGroup?: string | null,
  options?: { bulkPricingGroupId?: string | null }
): string | null {
  const trimmed = (variantGroup || '').trim()
  if (trimmed) return trimmed

  const key = normalizeVariantNameKey(name)
  if (PREP_VARIANT_NAMES.has(key)) return VARIANT_GROUP_PREPARO
  if (options?.bulkPricingGroupId) return VARIANT_GROUP_PREPARO

  return null
}

/** Variação que representa tamanho de pizza (Pequena, Média…), não modo de preparo. */
export function isPizzaSizeVariant(v: { variantGroup?: string | null; name: string }): boolean {
  const group = (v.variantGroup || '').toLowerCase().trim()
  if (group === 'preparo' || group === 'modo' || group === 'modo de preparo') return false
  if (group === 'tamanho' || group === 'size') return true
  if (group) return false

  const nameKey = normalizeVariantNameKey(v.name)
  if (PREP_VARIANT_NAMES.has(nameKey)) return false
  return PIZZA_SIZE_NAMES.has(nameKey)
}
