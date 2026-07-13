/**
 * Após importar cardápio (Anota/iFood/etc.): grupos em buildYourOwnCustomGroups + extras GROUP
 * passam a existir também em Tenant.menuComplementLibrary e tags __complement_lib__ no produto,
 * para o editor (aba Complementos + vínculo no produto) ficar alinhado ao cardápio público.
 */
import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { libraryGroupToProductStoredGroup } from '@/lib/menu/complement-product-groups'
import {
  complementLibraryGroupKey,
  newComplementItemId,
  parseMenuComplementLibrary,
  resolveComplementChoiceLimits,
  type MenuComplementLibraryGroup,
  type MenuComplementLibraryItem,
} from '@/lib/menu/menu-complement-library'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'
import { parseProductEditorMeta } from '@/lib/menu/product-editor-meta'
import type { TemplateSelectionType } from '@/lib/menu/menu-templates'
import { syncComplementLibraryToProduct } from '@/lib/menu/sync-complement-library-to-product'

export type NormalizeImportedGroupsResult = {
  productsUpdated: number
  groupsAppendedToLibrary: number
}

type StoredGroupRow = {
  key: string
  name: string
  minRequired?: number | null
  maxAllowed?: number | null
  maxIncluded?: number | null
  includedCount?: number | null
  pricePerExtra?: number | null
  order?: number
  libraryGroupId?: string
}

function parseStoredGroups(raw: unknown): StoredGroupRow[] {
  if (!Array.isArray(raw)) return []
  const out: StoredGroupRow[] = []
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i]
    if (!row || typeof row !== 'object') continue
    const g = row as Record<string, unknown>
    const name = String(g.name || '').trim()
    const key = String(g.key || name || `group-${i}`).trim()
    if (!name) continue
    out.push({
      key,
      name,
      minRequired: typeof g.minRequired === 'number' ? g.minRequired : null,
      maxAllowed: typeof g.maxAllowed === 'number' ? g.maxAllowed : null,
      maxIncluded: typeof g.maxIncluded === 'number' ? g.maxIncluded : null,
      includedCount: typeof g.includedCount === 'number' ? g.includedCount : null,
      pricePerExtra: typeof g.pricePerExtra === 'number' ? g.pricePerExtra : null,
      order: typeof g.order === 'number' ? g.order : i,
      libraryGroupId:
        typeof g.libraryGroupId === 'string' ? g.libraryGroupId : undefined,
    })
  }
  return out
}

function extraMatchesGroup(
  extraGroupKey: string | null | undefined,
  group: StoredGroupRow
): boolean {
  if (!extraGroupKey) return false
  const ek = normalizeOptionGroupKey(extraGroupKey)
  const gk = normalizeOptionGroupKey(group.key)
  const gn = normalizeOptionGroupKey(group.name)
  return ek === gk || ek === gn || extraGroupKey === group.key
}

function inferSelectionType(minRequired: number, maxAllowed: number | null): TemplateSelectionType {
  if (maxAllowed === 1 && minRequired >= 1) return 'RADIO'
  return 'CHECKBOX'
}

function buildGroupSignature(group: StoredGroupRow, items: MenuComplementLibraryItem[]): string {
  const gPart = [
    group.name.trim().toLowerCase(),
    normalizeOptionGroupKey(group.key),
    String(group.minRequired ?? 0),
    String(group.maxAllowed ?? ''),
    String(group.maxIncluded ?? group.includedCount ?? ''),
  ].join('\t')
  const iPart = items
    .map((it) => `${it.name.trim().toLowerCase()}\t${Math.round(it.price * 100)}`)
    .sort()
    .join('|')
  return `${gPart}::${iPart}`
}

function stableImportedGroupId(signature: string): string {
  const h = createHash('sha256').update(signature).digest('hex').slice(0, 12)
  return `mcg_imp_${h}`
}

function itemsFromExtras(
  extras: Array<{ name: string; price: number; kind: string | null; groupKey: string | null }>,
  group: StoredGroupRow
): MenuComplementLibraryItem[] {
  const map = new Map<string, MenuComplementLibraryItem>()
  for (const e of extras) {
    if (e.kind !== 'GROUP' || !extraMatchesGroup(e.groupKey, group)) continue
    const name = String(e.name || '').trim()
    if (!name) continue
    const price = Math.round(Number(e.price || 0) * 100) / 100
    const prev = map.get(name.toLowerCase())
    if (!prev || price > prev.price) {
      map.set(name.toLowerCase(), {
        id: newComplementItemId(),
        name,
        price,
        order: map.size,
      })
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

function storedRowToLibraryGroup(
  group: StoredGroupRow,
  items: MenuComplementLibraryItem[],
  groupId: string,
  order: number
): MenuComplementLibraryGroup {
  const minRequired = Math.max(0, Math.floor(Number(group.minRequired ?? 0)))
  const maxRaw = group.maxAllowed
  const maxAllowed =
    maxRaw != null && Number.isFinite(Number(maxRaw)) && Number(maxRaw) > 0
      ? Math.floor(Number(maxRaw))
      : null
  const selectionType = inferSelectionType(minRequired, maxAllowed)
  const rules = resolveComplementChoiceLimits(selectionType, {
    mandatory: minRequired > 0,
    minRequired,
    maxAllowed,
  })
  const included =
    group.includedCount != null
      ? Math.max(0, Math.floor(Number(group.includedCount)))
      : group.maxIncluded != null
        ? Math.max(0, Math.floor(Number(group.maxIncluded)))
        : 0
  const pricePerExtra = Math.max(0, Number(group.pricePerExtra ?? 0))

  return {
    id: groupId,
    key: complementLibraryGroupKey(groupId),
    name: group.name,
    selectionType,
    mandatory: rules.mandatory,
    status: 'ACTIVE',
    minRequired: rules.minRequired,
    maxAllowed: rules.maxAllowed,
    includedCount: included,
    allowExtra: pricePerExtra > 0,
    maxExtraCount: null,
    extraUnitPrice: pricePerExtra > 0 ? pricePerExtra : null,
    autoAdvance: rules.autoAdvance,
    showPriceOnlyAfterIncluded: false,
    pricingMode: 'PER_ITEM',
    priceTiers: [],
    items,
    order,
  }
}

function appendComplementLibTag(tags: string[], groupId: string): string[] {
  const token = `__complement_lib__:${groupId}`
  if (tags.includes(token)) return tags
  return [...tags, token]
}

function mergeStoredGroupsWithLibrary(
  existing: unknown,
  storedFromLib: ReturnType<typeof libraryGroupToProductStoredGroup>
): object[] {
  const base = Array.isArray(existing) ? [...(existing as Record<string, unknown>[])] : []
  const libId = storedFromLib.libraryGroupId
  const keyNorm = normalizeOptionGroupKey(storedFromLib.key)
  const filtered = base.filter((g) => {
    if (!g || typeof g !== 'object') return false
    const row = g as Record<string, unknown>
    if (libId && row.libraryGroupId === libId) return false
    return normalizeOptionGroupKey(String(row.key)) !== keyNorm
  })
  const maxOrder = filtered.reduce((m, g) => {
    const o = Number((g as Record<string, unknown>).order)
    return Math.max(m, Number.isFinite(o) ? o : 0)
  }, -1)
  return [...filtered, { ...storedFromLib, order: maxOrder + 1 }] as object[]
}

/**
 * Converte produtos com buildYourOwnCustomGroups + extras GROUP para a biblioteca do editor.
 * Idempotente: reutiliza grupos pelo mesmo conteúdo (assinatura estável).
 */
export async function normalizeImportedCustomGroupsToComplementLibraryForTenant(
  prisma: PrismaClient,
  tenantId: string,
  opts?: { log?: (msg: string) => void }
): Promise<NormalizeImportedGroupsResult> {
  const log = opts?.log ?? (() => {})

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { menuComplementLibrary: true },
  })
  if (!tenant) {
    return { productsUpdated: 0, groupsAppendedToLibrary: 0 }
  }

  const products = await prisma.product.findMany({
    where: { tenantId, isActive: true },
    include: {
      extras: { where: { isActive: true }, orderBy: { name: 'asc' } },
    },
  })

  let library = parseMenuComplementLibrary(tenant.menuComplementLibrary)
  const pendingGroups = new Map<string, MenuComplementLibraryGroup>()

  type ProductPlan = {
    productId: string
    productName: string
    tags: string[]
    storedGroups: StoredGroupRow[]
    groupIds: string[]
    mergedJson: object[]
  }

  const plans: ProductPlan[] = []

  for (const p of products) {
    const stored = parseStoredGroups(p.buildYourOwnCustomGroups)
    if (stored.length === 0) continue

    const meta = parseProductEditorMeta(p.tags ?? [], Boolean(p.isFeatured))
    const groupIds: string[] = [...meta.complementGroupIds]
    let tags = [...(p.tags ?? [])]
    let mergedJson: object[] = Array.isArray(p.buildYourOwnCustomGroups)
      ? [...(p.buildYourOwnCustomGroups as object[])]
      : []
    let changed = false

    for (const row of stored) {
      const items = itemsFromExtras(
        p.extras.map((e) => ({
          name: e.name,
          price: e.price,
          kind: e.kind,
          groupKey: e.groupKey,
        })),
        row
      )
      if (items.length === 0) continue

      const signature = buildGroupSignature(row, items)
      const groupId = stableImportedGroupId(signature)

      if (!library.some((g) => g.id === groupId) && !pendingGroups.has(groupId)) {
        pendingGroups.set(
          groupId,
          storedRowToLibraryGroup(row, items, groupId, library.length + pendingGroups.size)
        )
        log(`[normalize-import] biblioteca + "${row.name}" (${items.length} itens)`)
      }

      if (!groupIds.includes(groupId)) {
        groupIds.push(groupId)
        changed = true
      }
      tags = appendComplementLibTag(tags, groupId)

      const libGroup =
        library.find((g) => g.id === groupId) ?? pendingGroups.get(groupId)
      if (libGroup) {
        const storedFromLib = libraryGroupToProductStoredGroup(libGroup, row.order ?? 0)
        mergedJson = mergeStoredGroupsWithLibrary(mergedJson, storedFromLib)
        changed = true
      }
    }

    if (!changed && groupIds.length === meta.complementGroupIds.length) continue

    plans.push({
      productId: p.id,
      productName: p.name,
      tags,
      storedGroups: stored,
      groupIds,
      mergedJson,
    })
  }

  let groupsAppendedToLibrary = 0
  if (pendingGroups.size > 0) {
    library = [...library, ...pendingGroups.values()]
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { menuComplementLibrary: library as object[] },
    })
    groupsAppendedToLibrary = pendingGroups.size
  }

  const tenant2 = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { menuComplementLibrary: true },
  })
  const libraryFinal = parseMenuComplementLibrary(tenant2?.menuComplementLibrary)

  let productsUpdated = 0
  for (const plan of plans) {
    await prisma.product.update({
      where: { id: plan.productId },
      data: {
        tags: plan.tags,
        buildYourOwnCustomGroups: plan.mergedJson,
      },
    })
    await syncComplementLibraryToProduct(prisma, plan.productId, plan.groupIds, libraryFinal)
    productsUpdated += 1
    log(`[normalize-import] produto "${plan.productName}" → ${plan.groupIds.length} grupo(s)`)
  }

  return { productsUpdated, groupsAppendedToLibrary }
}
