import { normalizeDigits } from '@/lib/utils/brazil-phone'

/** Normaliza telefone BR para armazenamento/login (preferência: 55 + DDD + número). */
export function normalizeWaiterPhone(value: unknown): string | null {
  const d = normalizeDigits(String(value ?? ''))
  if (d.length < 10) return null
  if (d.length >= 10 && d.length <= 11 && !d.startsWith('55')) return `55${d}`
  if (d.startsWith('55') && d.length >= 12 && d.length <= 13) return d
  if (d.length >= 10 && d.length <= 13) return d
  return null
}

/** Variantes para casar cadastro e digitação no app (com/sem 55). */
export function waiterPhoneLookupVariants(value: unknown): string[] {
  const d = normalizeDigits(String(value ?? ''))
  if (d.length < 10) return []
  const out = new Set<string>()
  out.add(d)
  const normalized = normalizeWaiterPhone(d)
  if (normalized) out.add(normalized)
  if (d.length >= 10 && d.length <= 11 && !d.startsWith('55')) {
    out.add(`55${d}`)
    out.add(d)
  }
  if (d.startsWith('55') && d.length >= 12) {
    out.add(d.slice(2))
  }
  return [...out].filter(Boolean)
}
