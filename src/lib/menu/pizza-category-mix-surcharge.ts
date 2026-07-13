/**
 * Acréscimo ao misturar sabores de famílias de categoria na pizza multi-sabor.
 */
export type PizzaCategoryFamily = 'TRADICIONAL' | 'ESPECIAL' | 'DOCE'

export type PizzaCategoryMixSurchargeRule = {
  familyA: PizzaCategoryFamily
  familyB: PizzaCategoryFamily
  amount: number
}

export const PIZZA_CATEGORY_FAMILIES: PizzaCategoryFamily[] = ['TRADICIONAL', 'ESPECIAL', 'DOCE']

export const PIZZA_CATEGORY_FAMILY_LABELS: Record<PizzaCategoryFamily, string> = {
  TRADICIONAL: 'Tradicionais',
  ESPECIAL: 'Especiais',
  DOCE: 'Doces',
}

/** Regras padrão da Pizzaria Sabor Nordestino. */
export const PIZZARIA_SABOR_NORDESTINO_MIX_RULES: PizzaCategoryMixSurchargeRule[] = [
  { familyA: 'TRADICIONAL', familyB: 'ESPECIAL', amount: 8 },
  { familyA: 'TRADICIONAL', familyB: 'DOCE', amount: 5 },
]

const FAMILY_SET = new Set<string>(PIZZA_CATEGORY_FAMILIES)

function normalizeCategoryName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Identifica família da categoria pelo nome (ex.: "Pizzas Tradicionais"). */
export function classifyPizzaCategoryFamily(categoryName: string): PizzaCategoryFamily | null {
  const n = normalizeCategoryName(categoryName)
  if (/doce/.test(n)) return 'DOCE'
  if (/especial/.test(n)) return 'ESPECIAL'
  if (/tradicional/.test(n)) return 'TRADICIONAL'
  return null
}

export function parsePizzaCategoryMixSurchargeRules(raw: unknown): PizzaCategoryMixSurchargeRule[] {
  if (!Array.isArray(raw)) return []
  const out: PizzaCategoryMixSurchargeRule[] = []
  const seen = new Set<string>()
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const a = String((row as { familyA?: string }).familyA || '').toUpperCase()
    const b = String((row as { familyB?: string }).familyB || '').toUpperCase()
    const amount = Number((row as { amount?: number }).amount)
    if (!FAMILY_SET.has(a) || !FAMILY_SET.has(b) || a === b) continue
    if (!Number.isFinite(amount) || amount <= 0) continue
    const key = [a, b].sort().join('|')
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      familyA: a as PizzaCategoryFamily,
      familyB: b as PizzaCategoryFamily,
      amount: Math.round(amount * 100) / 100,
    })
  }
  return out
}

function rulePairKey(a: PizzaCategoryFamily, b: PizzaCategoryFamily): string {
  return [a, b].sort().join('|')
}

function formatRuleDetail(rule: PizzaCategoryMixSurchargeRule): string {
  const la = PIZZA_CATEGORY_FAMILY_LABELS[rule.familyA]
  const lb = PIZZA_CATEGORY_FAMILY_LABELS[rule.familyB]
  return `Mistura ${la} + ${lb} (+R$ ${rule.amount.toFixed(2)})`
}

export type PizzaCategoryMixSurcharge = {
  amount: number
  details: string[]
}

/** Soma acréscimos das regras cadastradas quando a pizza mistura famílias diferentes. */
export function computePizzaCategoryMixSurcharge(
  categoryNames: string[],
  rules: PizzaCategoryMixSurchargeRule[]
): PizzaCategoryMixSurcharge {
  if (!rules.length) {
    return { amount: 0, details: [] }
  }

  const families = new Set<PizzaCategoryFamily>()
  for (const name of categoryNames) {
    const f = classifyPizzaCategoryFamily(name)
    if (f) families.add(f)
  }

  if (families.size < 2) {
    return { amount: 0, details: [] }
  }

  const details: string[] = []
  let amount = 0

  for (const rule of rules) {
    if (families.has(rule.familyA) && families.has(rule.familyB)) {
      amount += rule.amount
      details.push(formatRuleDetail(rule))
    }
  }

  return { amount, details }
}

/** Texto resumido para o cardápio (ex.: "Tradicionais + Especiais: +R$ 8,00"). */
export function formatMixSurchargeRulesHint(rules: PizzaCategoryMixSurchargeRule[]): string {
  if (!rules.length) return ''
  return rules
    .map((r) => {
      const la = PIZZA_CATEGORY_FAMILY_LABELS[r.familyA]
      const lb = PIZZA_CATEGORY_FAMILY_LABELS[r.familyB]
      return `${la} + ${lb}: +R$ ${r.amount.toFixed(2)}`
    })
    .join('. ')
}
