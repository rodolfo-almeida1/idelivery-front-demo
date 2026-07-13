export const INGREDIENT_UNITS = [
  { value: 'UN', label: 'Unidade (un)' },
  { value: 'G', label: 'Gramas (g)' },
  { value: 'KG', label: 'Quilogramas (kg)' },
  { value: 'ML', label: 'Mililitros (ml)' },
  { value: 'L', label: 'Litros (l)' },
] as const

export type IngredientUnit = (typeof INGREDIENT_UNITS)[number]['value']

const VALID_UNITS = new Set<string>(INGREDIENT_UNITS.map((u) => u.value))

export function normalizeIngredientUnit(value: unknown): IngredientUnit {
  const raw = typeof value === 'string' ? value.trim().toUpperCase() : 'UN'
  return VALID_UNITS.has(raw) ? (raw as IngredientUnit) : 'UN'
}

export function ingredientUnitLabel(unit: string): string {
  return INGREDIENT_UNITS.find((u) => u.value === unit)?.label ?? unit
}

export function formatIngredientQty(qty: number, unit: string): string {
  const rounded = Math.abs(qty - Math.round(qty)) < 0.001 ? Math.round(qty) : Math.round(qty * 100) / 100
  const suffix =
    unit === 'UN'
      ? ' un'
      : unit === 'G'
        ? ' g'
        : unit === 'KG'
          ? ' kg'
          : unit === 'ML'
            ? ' ml'
            : unit === 'L'
              ? ' l'
              : ` ${unit.toLowerCase()}`
  return `${rounded}${suffix}`
}
