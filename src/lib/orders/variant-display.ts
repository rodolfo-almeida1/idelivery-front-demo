/** Rótulo exibido ao lojista/cliente: junta grupo da variação (pergunta) com a escolha. */

import { formatCurrency } from '@/lib/utils/format'

export function normalizeCatalogToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export type CatalogVariantRow = { id: string; name: string; variantGroup: string | null }

/**
 * Resolve variação do cardápio a partir do payload do checkout/carrinho.
 * Aceita id, nome simples ("Frito") ou composto ("Preparo Frito").
 */
export function resolveCatalogVariantForOrderValidation(
  catalogVariants: CatalogVariantRow[],
  selected: { variantId?: string; name?: string }
): CatalogVariantRow | undefined {
  const byId = new Map(catalogVariants.map((r) => [r.id, r]))

  const vid = selected.variantId?.trim()
  if (vid) {
    const direct = byId.get(vid)
    if (direct) return direct
  }

  const rawName = selected.name?.trim()
  if (!rawName) return undefined

  const norm = normalizeCatalogToken(rawName)
  const byExactName = catalogVariants.find((r) => normalizeCatalogToken(r.name) === norm)
  if (byExactName) return byExactName

  for (const row of catalogVariants) {
    const group = (row.variantGroup || '').trim()
    if (!group) continue

    const composite = `${group} ${row.name}`.trim()
    if (normalizeCatalogToken(rawName) === normalizeCatalogToken(composite)) {
      return row
    }
    const prefix = `${group} `
    if (rawName.startsWith(prefix)) {
      const choice = rawName.slice(prefix.length).trim()
      if (normalizeCatalogToken(choice) === normalizeCatalogToken(row.name)) {
        return row
      }
    }
  }

  return undefined
}

export function buildPersistedVariantDisplayName(
  catalogVariants: CatalogVariantRow[],
  selected: { variantId?: string; name?: string }
): string {
  const vid = selected.variantId?.trim()
  const byId = vid ? catalogVariants.find((r) => r.id === vid) : undefined
  if (byId) {
    const g = (byId.variantGroup || '').trim()
    const n = (byId.name || '').trim()
    if (g && n) return `${g} ${n}`
    return n || g
  }
  const rawName = selected.name?.trim()
  if (!rawName) return ''
  const norm = normalizeCatalogToken(rawName)
  const byName = catalogVariants.find((r) => normalizeCatalogToken(r.name) === norm)
  if (byName) {
    const g = (byName.variantGroup || '').trim()
    const n = (byName.name || '').trim()
    if (g && n) return `${g} ${n}`
    return n || rawName
  }
  return rawName
}

/** Mapeia groupKey → título do grupo (como no cardápio), a partir de buildYourOwnCustomGroups. */
export function parseCustomGroupLabels(raw: unknown): Map<string, string> {
  const map = new Map<string, string>()
  if (!Array.isArray(raw)) return map
  raw.forEach((g: unknown, index: number) => {
    const row = g as Record<string, unknown>
    const key = String(row?.key || '').trim()
    if (!key) return
    const name = String(row?.name || `Grupo ${index + 1}`).trim()
    map.set(key, name || key)
  })
  return map
}

export type CatalogExtraRow = {
  id: string
  name: string
  kind: string | null
  groupKey: string | null
}

/**
 * Persiste rótulo claro para extras, em especial kind=GROUP (ex.: "Deseja Maçaricar? SIM").
 */
/** Sufixo sintético do carrinho (ex.: preço em faixas / quantidade → `extraId-0`). */
export function stripSyntheticCartExtraId(extraId: string): string {
  return extraId.replace(/-\d+$/, '')
}

/**
 * Resolve um extra do cardápio a partir do payload do checkout/carrinho.
 * Aceita id com sufixo sintético, nome simples ("Q. Coalho") ou composto ("Recheios Q. Coalho").
 */
export function resolveCatalogExtraForOrderValidation(
  catalogExtras: CatalogExtraRow[],
  groupLabels: Map<string, string>,
  selected: { extraId?: string; name?: string }
): CatalogExtraRow | undefined {
  const byId = new Map(catalogExtras.map((r) => [r.id, r]))

  const eid = selected.extraId?.trim()
  if (eid) {
    const direct = byId.get(eid)
    if (direct) return direct
    const baseId = stripSyntheticCartExtraId(eid)
    if (baseId !== eid) {
      const byBase = byId.get(baseId)
      if (byBase) return byBase
    }
  }

  const rawName = selected.name?.trim()
  if (!rawName) return undefined

  const norm = normalizeCatalogToken(rawName)
  const byExactName = catalogExtras.find((r) => normalizeCatalogToken(r.name) === norm)
  if (byExactName) return byExactName

  for (const row of catalogExtras) {
    const gk = (row.groupKey || '').trim()
    if (!gk) continue
    const groupTitle = (groupLabels.get(gk) || gk).trim()
    if (!groupTitle) continue

    const composite = `${groupTitle} ${row.name}`.trim()
    if (normalizeCatalogToken(rawName) === normalizeCatalogToken(composite)) {
      return row
    }
    const prefix = `${groupTitle} `
    if (rawName.startsWith(prefix)) {
      const choice = rawName.slice(prefix.length).trim()
      if (normalizeCatalogToken(choice) === normalizeCatalogToken(row.name)) {
        return row
      }
    }
  }

  return undefined
}

export function buildPersistedExtraDisplayName(
  catalogExtras: CatalogExtraRow[],
  groupLabels: Map<string, string>,
  selected: { extraId?: string; name?: string }
): string {
  const eid = selected.extraId?.trim()
  const byId = eid ? catalogExtras.find((r) => r.id === eid) : undefined

  const resolveWithRow = (row: CatalogExtraRow, fallbackChoice: string): string => {
    const choice = (fallbackChoice || row.name || '').trim()
    const gk = (row.groupKey || '').trim()
    if (gk) {
      const groupTitle = (groupLabels.get(gk) || gk).trim()
      if (groupTitle && choice) return `${groupTitle} ${choice}`
    }
    return choice || row.name
  }

  if (byId) {
    return resolveWithRow(byId, selected.name?.trim() || byId.name)
  }

  const rawName = selected.name?.trim()
  if (!rawName) return ''
  const norm = normalizeCatalogToken(rawName)
  const byName = catalogExtras.find((r) => normalizeCatalogToken(r.name) === norm)
  if (byName) {
    return resolveWithRow(byName, rawName)
  }
  return rawName
}

export function formatVariantLineForUi(variantGroup: string | null | undefined, choiceName: string): string {
  const g = (variantGroup || '').trim()
  const n = (choiceName || '').trim()
  if (g && n) return `${g} ${n}`
  return n || g
}

/** Exibe nome persistido de opção/adicional com preço adicional, se houver. */
export function formatStoredModifierLine(name: string, price?: number | null): string {
  const n = (name || '').trim()
  const p = price != null ? Number(price) : 0
  if (p > 0.009) return `${n} (+${formatCurrency(p)})`
  return n
}
