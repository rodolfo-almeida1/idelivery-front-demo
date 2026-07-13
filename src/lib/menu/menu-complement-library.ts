import type { TemplateSelectionType } from '@/lib/menu/menu-templates'
import {
  normalizeComplementPricingMode,
  parseComplementPriceTiers,
  type ComplementPriceTier,
  type ComplementPricingMode,
} from '@/lib/menu/complement-pricing'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'

export type MenuComplementStatus = 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK'

export type MenuComplementLibraryItem = {
  id: string
  name: string
  price: number
  /** Ativo / inativo / em falta (por opção). Legado: só `isOutOfStock`. */
  status?: MenuComplementStatus
  isOutOfStock?: boolean
  pdvCode?: string
  description?: string
  /** URL pública (upload ou link) exibida na opção do complemento. */
  imageUrl?: string
  order?: number
}

function parseComplementItemImageUrl(raw: unknown): string | undefined {
  const u = String(raw ?? '').trim()
  if (!u) return undefined
  if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/')) return u
  return undefined
}

export function normalizeComplementInternalSubtitle(input: unknown): string | undefined {
  const s = String(input ?? '').trim()
  if (!s) return undefined
  return s.slice(0, 160)
}

export type MenuComplementLibraryGroup = {
  id: string
  key: string
  name: string
  /** Identificador interno no painel; não vai para o cardápio público. */
  internalSubtitle?: string
  selectionType: TemplateSelectionType
  mandatory?: boolean
  status: MenuComplementStatus
  minRequired?: number | null
  maxAllowed?: number | null
  includedCount?: number | null
  allowExtra?: boolean
  maxExtraCount?: number | null
  extraUnitPrice?: number | null
  autoAdvance?: boolean
  showPriceOnlyAfterIncluded?: boolean
  /** PER_ITEM = preço de cada opção; TIERED = faixas por quantidade total selecionada */
  pricingMode?: ComplementPricingMode
  priceTiers?: ComplementPriceTier[]
  items: MenuComplementLibraryItem[]
  order?: number
}

export function parseMenuComplementLibrary(raw: unknown): MenuComplementLibraryGroup[] {
  if (!Array.isArray(raw)) return []
  const out: MenuComplementLibraryGroup[] = []
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i]
    if (!row || typeof row !== 'object') continue
    const g = row as Record<string, unknown>
    const name = String(g.name || '').trim()
    if (!name) continue
    const id = String(g.id || `mcg-legacy-${i}`)
    const storedKey = String(g.key || '').trim()
    const key = storedKey || complementLibraryGroupKey(id)
    const selectionType: TemplateSelectionType =
      g.selectionType === 'RADIO' || g.selectionType === 'QUANTITY' ? g.selectionType : 'CHECKBOX'
    const status: MenuComplementStatus =
      g.status === 'INACTIVE' || g.status === 'OUT_OF_STOCK' ? g.status : 'ACTIVE'
    const itemsRaw = Array.isArray(g.items) ? g.items : []
    const items: MenuComplementLibraryItem[] = []
    for (let j = 0; j < itemsRaw.length; j++) {
      const it = itemsRaw[j]
      if (!it || typeof it !== 'object') continue
      const o = it as Record<string, unknown>
      const itemName = String(o.name || '').trim()
      if (!itemName) continue
      const price = Number(o.price)
      const status = parseComplementItemStatus(o)
      items.push({
        id: String(o.id || `item-${j}`),
        name: itemName,
        price: Number.isFinite(price) && price >= 0 ? price : 0,
        status,
        isOutOfStock: status === 'OUT_OF_STOCK',
        pdvCode: typeof o.pdvCode === 'string' ? o.pdvCode.trim() || undefined : undefined,
        description:
          typeof o.description === 'string' ? o.description.trim() || undefined : undefined,
        imageUrl: parseComplementItemImageUrl(o.imageUrl),
        order: typeof o.order === 'number' ? o.order : j,
      })
    }

    const minRequiredStored =
      typeof g.minRequired === 'number' ? g.minRequired : null
    const mandatoryStored = isComplementGroupMandatory(selectionType, {
      mandatory: Boolean(g.mandatory),
      minRequired: minRequiredStored,
    })
    const rules = buildComplementGroupRules(
      selectionType,
      selectionType === 'RADIO' ? true : mandatoryStored
    )

    out.push({
      id,
      key,
      name,
      internalSubtitle: normalizeComplementInternalSubtitle(g.internalSubtitle),
      selectionType,
      mandatory: rules.mandatory,
      status,
      minRequired:
        selectionType === 'RADIO'
          ? 1
          : typeof minRequiredStored === 'number'
            ? minRequiredStored
            : rules.minRequired,
      maxAllowed:
        typeof g.maxAllowed === 'number'
          ? g.maxAllowed
          : selectionType === 'RADIO'
            ? 1
            : null,
      includedCount: typeof g.includedCount === 'number' ? g.includedCount : null,
      allowExtra: Boolean(g.allowExtra),
      maxExtraCount: typeof g.maxExtraCount === 'number' ? g.maxExtraCount : null,
      extraUnitPrice: typeof g.extraUnitPrice === 'number' ? g.extraUnitPrice : null,
      autoAdvance: rules.autoAdvance,
      showPriceOnlyAfterIncluded: Boolean(g.showPriceOnlyAfterIncluded),
      pricingMode: normalizeComplementPricingMode(g.pricingMode),
      priceTiers: parseComplementPriceTiers(g.priceTiers),
      items,
      order: typeof g.order === 'number' ? g.order : i,
    })
  }
  return dedupeComplementLibraryKeys(out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)))
}

export function newComplementGroupId(): string {
  return `mcg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** Cópia independente (novo id/chave/opções) para vincular em outros produtos. */
export function cloneComplementLibraryGroup(
  source: MenuComplementLibraryGroup,
  order: number
): MenuComplementLibraryGroup {
  const id = newComplementGroupId()
  return {
    ...source,
    id,
    key: complementLibraryGroupKey(id),
    name: `${source.name} (cópia)`,
    items: source.items.map((it, i) => ({
      ...it,
      id: newComplementItemId(),
      order: i,
    })),
    order,
  }
}

/** Chave técnica única do grupo (independente do nome exibido — permite vários "Recheios"). */
export function complementLibraryGroupKey(groupId: string): string {
  return normalizeOptionGroupKey(groupId)
}

/** Corrige bibliotecas legadas em que `key` vinha só do nome e colidiu. */
export function dedupeComplementLibraryKeys(
  groups: MenuComplementLibraryGroup[]
): MenuComplementLibraryGroup[] {
  const seen = new Set<string>()
  return groups.map((g) => {
    let key = g.key
    if (!key || seen.has(key)) {
      key = complementLibraryGroupKey(g.id)
    }
    seen.add(key)
    return key === g.key ? g : { ...g, key }
  })
}

export function newComplementItemId(): string {
  return `mci_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function selectionTypeLabel(type: TemplateSelectionType): string {
  if (type === 'RADIO') return 'Opção única'
  if (type === 'QUANTITY') return 'Opção somável'
  return 'Opção múltipla'
}

export function pricingModeLabel(mode: ComplementPricingMode | undefined): string | null {
  if (mode === 'TIERED') return 'Faixas por quantidade'
  return null
}

export function statusLabel(status: MenuComplementStatus): string {
  if (status === 'INACTIVE') return 'Inativo'
  if (status === 'OUT_OF_STOCK') return 'Em falta'
  return 'Ativo'
}

/** Lê status de uma opção (campo novo ou legado `isOutOfStock`). */
export function parseComplementItemStatus(raw: Record<string, unknown>): MenuComplementStatus {
  if (raw.status === 'INACTIVE' || raw.status === 'OUT_OF_STOCK') return raw.status
  if (Boolean(raw.isOutOfStock)) return 'OUT_OF_STOCK'
  return 'ACTIVE'
}

/** Flags para ProductExtra a partir do grupo + opção da biblioteca. */
export function complementItemToExtraFlags(
  item: MenuComplementLibraryItem,
  groupStatus: MenuComplementStatus
): { isActive: boolean; isOutOfStock: boolean } {
  const itemStatus = item.status ?? (item.isOutOfStock ? 'OUT_OF_STOCK' : 'ACTIVE')
  if (groupStatus === 'INACTIVE' || itemStatus === 'INACTIVE') {
    return { isActive: false, isOutOfStock: false }
  }
  const isOutOfStock = itemStatus === 'OUT_OF_STOCK' || groupStatus === 'OUT_OF_STOCK'
  return { isActive: true, isOutOfStock }
}

export function normalizeComplementLibraryItemPayload(
  raw: {
    id?: string
    name?: string
    price?: number
    status?: string
    isOutOfStock?: boolean
    pdvCode?: string
    description?: string
    imageUrl?: string
  },
  order: number
): MenuComplementLibraryItem | null {
  const itemName = String(raw?.name || '').trim()
  if (!itemName) return null
  const price = Number(raw?.price)
  const status = parseComplementItemStatus(raw as Record<string, unknown>)
  const pdv = String(raw?.pdvCode || '').trim()
  const desc = String(raw?.description || '').trim()
  const imageUrl = parseComplementItemImageUrl(raw?.imageUrl)
  return {
    id: String(raw?.id || newComplementItemId()),
    name: itemName,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    status,
    isOutOfStock: status === 'OUT_OF_STOCK',
    ...(pdv ? { pdvCode: pdv } : {}),
    ...(desc ? { description: desc } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    order,
  }
}

/** Lê se o grupo é obrigatório (campo explícito ou minRequired legado). */
export function isComplementGroupMandatory(
  selectionType: TemplateSelectionType,
  opts: { mandatory?: boolean; minRequired?: number | null }
): boolean {
  if (selectionType === 'RADIO') return true
  if (opts.mandatory === true) return true
  return (opts.minRequired ?? 0) > 0
}

/**
 * Regras alinhadas ao cardápio público (minRequired / maxAllowed / autoAdvance).
 * Opção única: sempre obrigatória (1 escolha). Múltipla/somável: segue o checkbox.
 */
export function buildComplementGroupRules(
  selectionType: TemplateSelectionType,
  mandatoryChoice: boolean
): Pick<MenuComplementLibraryGroup, 'mandatory' | 'minRequired' | 'maxAllowed' | 'autoAdvance'> {
  if (selectionType === 'RADIO') {
    return { mandatory: true, minRequired: 1, maxAllowed: 1, autoAdvance: true }
  }
  const mandatory = mandatoryChoice
  return {
    mandatory,
    minRequired: mandatory ? 1 : 0,
    maxAllowed: null,
    autoAdvance: false,
  }
}

/** Limites de escolha para opção múltipla / somável (estilo Brendi). */
export function resolveComplementChoiceLimits(
  selectionType: TemplateSelectionType,
  opts: {
    mandatory?: boolean
    minRequired?: number | null
    maxAllowed?: number | null
  }
): Pick<MenuComplementLibraryGroup, 'mandatory' | 'minRequired' | 'maxAllowed' | 'autoAdvance'> {
  if (selectionType === 'RADIO') {
    return buildComplementGroupRules('RADIO', true)
  }

  const min = Math.max(0, Math.floor(Number(opts.minRequired) || 0))
  const maxRaw = opts.maxAllowed
  const max =
    maxRaw != null && Number.isFinite(Number(maxRaw)) && Number(maxRaw) > 0
      ? Math.floor(Number(maxRaw))
      : null

  const mandatory = Boolean(opts.mandatory) || min > 0
  let minRequired = mandatory && min < 1 ? 1 : min

  if (max != null && max < minRequired) {
    minRequired = max
  }

  return {
    mandatory,
    minRequired,
    maxAllowed: max,
    autoAdvance: false,
  }
}

export function mandatoryLabel(
  selectionType: TemplateSelectionType,
  mandatory: boolean
): string {
  if (selectionType === 'RADIO' || mandatory) return 'Obrigatória'
  return 'Opcional'
}
