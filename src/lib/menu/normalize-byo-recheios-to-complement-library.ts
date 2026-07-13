/**
 * Converte recheios legados (ProductExtra kind RECHEIO/null) de produtos BYO
 * para o modelo do editor atual: Tenant.menuComplementLibrary + tags __complement_lib__ +
 * ProductExtra kind GROUP + buildYourOwnCustomGroups (mesclado se já existir JSON).
 *
 * Usado após importar/migrar cardápio e disponível para scripts pontuais.
 */
import { createHash } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import {
  newComplementItemId,
  parseMenuComplementLibrary,
  resolveComplementChoiceLimits,
  type MenuComplementLibraryGroup,
} from '@/lib/menu/menu-complement-library'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'
import { parseProductEditorMeta } from '@/lib/menu/product-editor-meta'
import { syncComplementLibraryToProduct } from '@/lib/menu/sync-complement-library-to-product'

export type NormalizeByoRecheiosResult = {
  productsUpdated: number
  groupsAppendedToLibrary: number
}

export function isLegacyByoRecheioKind(kind: string | null): boolean {
  if (kind === 'EXTRA' || kind === 'GROUP') return false
  return kind === 'RECHEIO' || kind == null
}

function signatureFromExtras(
  extras: Array<{ name: string; price: number; kind: string | null }>
): string {
  const recheios = extras
    .filter((e) => isLegacyByoRecheioKind(e.kind))
    .map((e) => ({
      n: String(e.name || '')
        .trim()
        .toLowerCase(),
      p: Math.round(Number(e.price || 0) * 100) / 100,
    }))
    .filter((e) => e.n.length > 0)
    .sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : a.p - b.p))
  return recheios.map((e) => `${e.n}\t${e.p}`).join('|')
}

function stableGroupId(signature: string): string {
  const h = createHash('sha256').update(signature).digest('hex').slice(0, 12)
  return `mcg_byo_${h}`
}

function stableGroupKey(signature: string): string {
  const h = createHash('sha256').update(signature).digest('hex').slice(0, 10)
  return normalizeOptionGroupKey(`recheios-migracao-${h}`)
}

function buildStoredRecheioGroup(
  libKey: string,
  sectionName: string,
  p: {
    buildYourOwnMinRecheios: number | null
    buildYourOwnMaxRecheiosIncluded: number | null
    buildYourOwnPricePerExtraRecheio: number | null
  }
): Record<string, unknown> {
  const minRec = Math.max(0, Math.floor(Number(p.buildYourOwnMinRecheios ?? 1)))
  const maxIncRaw = p.buildYourOwnMaxRecheiosIncluded
  const maxInc =
    maxIncRaw != null && Number.isFinite(Number(maxIncRaw))
      ? Math.max(0, Math.floor(Number(maxIncRaw)))
      : 0
  const pricePerExtra = Math.max(0, Number(p.buildYourOwnPricePerExtraRecheio ?? 0))

  return {
    key: libKey,
    name: sectionName,
    selectionType: 'CHECKBOX',
    minRequired: minRec,
    maxAllowed: null,
    includedCount: maxInc,
    maxIncluded: maxInc,
    allowExtra: pricePerExtra > 0,
    maxExtraCount: null,
    extraUnitPrice: pricePerExtra,
    pricePerExtra,
    autoAdvance: false,
    showPriceOnlyAfterIncluded: false,
    order: 0,
  }
}

function mergeCustomGroupsWithRecheio(
  existing: unknown,
  newGroup: Record<string, unknown>
): object[] {
  const base = Array.isArray(existing) ? [...(existing as Record<string, unknown>[])] : []
  const keyNorm = normalizeOptionGroupKey(String(newGroup.key))
  const filtered = base.filter((g) => {
    if (!g || typeof g !== 'object') return false
    return normalizeOptionGroupKey(String((g as Record<string, unknown>).key)) !== keyNorm
  })
  const maxOrder = filtered.reduce((m, g) => {
    const o = Number((g as Record<string, unknown>).order)
    return Math.max(m, Number.isFinite(o) ? o : 0)
  }, -1)
  return [...filtered, { ...newGroup, order: maxOrder + 1 }] as object[]
}

function appendComplementLibTag(tags: string[], groupId: string): string[] {
  const token = `__complement_lib__:${groupId}`
  if (tags.includes(token)) return tags
  return [...tags, token]
}

/**
 * Normaliza todos os produtos BYO do tenant que ainda têm recheios em formato legado.
 * Idempotente: produtos que já têm `__complement_lib__` nas tags são ignorados.
 */
export async function normalizeByoRecheiosToComplementLibraryForTenant(
  prisma: PrismaClient,
  tenantId: string,
  opts?: { log?: (msg: string) => void }
): Promise<NormalizeByoRecheiosResult> {
  const log = opts?.log ?? (() => {})

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, menuComplementLibrary: true },
  })
  if (!tenant) {
    log(`[normalize-byo] tenant ${tenantId} não encontrado`)
    return { productsUpdated: 0, groupsAppendedToLibrary: 0 }
  }

  const products = await prisma.product.findMany({
    where: { tenantId, isBuildYourOwn: true },
    include: {
      extras: {
        where: { isActive: true },
        orderBy: { name: 'asc' },
      },
    },
  })

  type ProductRow = (typeof products)[number]

  type Bucket = {
    signature: string
    products: ProductRow[]
    items: Array<{ name: string; price: number }>
    sectionName: string
  }

  const buckets = new Map<string, Bucket>()

  for (const p of products) {
    const meta = parseProductEditorMeta(p.tags ?? [], Boolean(p.isFeatured))
    if (meta.complementGroupIds.length > 0) continue

    const legacyRecheios = p.extras.filter((e) => isLegacyByoRecheioKind(e.kind))
    if (legacyRecheios.length === 0) continue

    const sig = signatureFromExtras(p.extras)
    if (!sig) continue

    let b = buckets.get(sig)
    if (!b) {
      const itemsMap = new Map<string, number>()
      for (const e of p.extras) {
        if (!isLegacyByoRecheioKind(e.kind)) continue
        const n = String(e.name || '').trim()
        if (!n) continue
        const price = Math.round(Number(e.price || 0) * 100) / 100
        const prev = itemsMap.get(n.toLowerCase())
        if (prev == null || price > prev) itemsMap.set(n.toLowerCase(), price)
      }
      const items = [...itemsMap.entries()]
        .map(([k, price]) => {
          const orig = p.extras.find(
            (x) => isLegacyByoRecheioKind(x.kind) && String(x.name || '').trim().toLowerCase() === k
          )
          return { name: String(orig?.name || k).trim(), price }
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

      b = {
        signature: sig,
        products: [],
        items,
        sectionName: p.buildYourOwnRecheiosLabel?.trim() || 'Escolha seus recheios',
      }
      buckets.set(sig, b)
    }
    b.products.push(p)
  }

  if (buckets.size === 0) {
    return { productsUpdated: 0, groupsAppendedToLibrary: 0 }
  }

  let library = parseMenuComplementLibrary(tenant.menuComplementLibrary)
  const newGroups: MenuComplementLibraryGroup[] = []

  for (const bucket of buckets.values()) {
    const groupId = stableGroupId(bucket.signature)
    if (library.some((g) => g.id === groupId) || newGroups.some((g) => g.id === groupId)) {
      continue
    }

    const groupKey = stableGroupKey(bucket.signature)
    const sample = bucket.products[0]
    const minRec = Math.max(0, Math.floor(Number(sample.buildYourOwnMinRecheios ?? 1)))
    const rules = resolveComplementChoiceLimits('CHECKBOX', {
      mandatory: minRec > 0,
      minRequired: minRec,
      maxAllowed: null,
    })

    const created: MenuComplementLibraryGroup = {
      id: groupId,
      key: groupKey,
      name: bucket.sectionName,
      selectionType: 'CHECKBOX',
      mandatory: rules.mandatory,
      status: 'ACTIVE',
      minRequired: rules.minRequired,
      maxAllowed: rules.maxAllowed,
      includedCount:
        sample.buildYourOwnMaxRecheiosIncluded != null
          ? Math.max(0, Math.floor(Number(sample.buildYourOwnMaxRecheiosIncluded)))
          : 0,
      allowExtra: Math.max(0, Number(sample.buildYourOwnPricePerExtraRecheio ?? 0)) > 0,
      maxExtraCount: null,
      extraUnitPrice:
        Math.max(0, Number(sample.buildYourOwnPricePerExtraRecheio ?? 0)) > 0
          ? Math.max(0, Number(sample.buildYourOwnPricePerExtraRecheio ?? 0))
          : null,
      autoAdvance: rules.autoAdvance,
      showPriceOnlyAfterIncluded: false,
      items: bucket.items.map((it, i) => ({
        id: newComplementItemId(),
        name: it.name,
        price: it.price,
        order: i,
      })),
      order: library.length + newGroups.length,
    }

    newGroups.push(created)
    log(`[normalize-byo] biblioteca + grupo "${created.name}" (${created.items.length} itens)`)
  }

  let groupsAppendedToLibrary = 0
  if (newGroups.length > 0) {
    library = [...library, ...newGroups]
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { menuComplementLibrary: library as object[] },
    })
    groupsAppendedToLibrary = newGroups.length
  }

  const tenant2 = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { menuComplementLibrary: true },
  })
  const libraryFinal = parseMenuComplementLibrary(tenant2?.menuComplementLibrary)

  let productsUpdated = 0
  for (const bucket of buckets.values()) {
    const groupId = stableGroupId(bucket.signature)
    const libGroup = libraryFinal.find((g) => g.id === groupId)
    if (!libGroup) {
      log(`[normalize-byo] ERRO: grupo ${groupId} não encontrado na biblioteca`)
      continue
    }

    for (const p of bucket.products) {
      const meta = parseProductEditorMeta(p.tags ?? [], Boolean(p.isFeatured))
      if (meta.complementGroupIds.length > 0) continue

      const legacyRecheioExtras = p.extras.filter((e) => isLegacyByoRecheioKind(e.kind))
      if (legacyRecheioExtras.length === 0) continue

      const legacyIds = legacyRecheioExtras.map((e) => e.id)
      const sectionName =
        p.buildYourOwnRecheiosLabel?.trim() || libGroup.name || 'Escolha seus recheios'

      const storedGroup = buildStoredRecheioGroup(libGroup.key, sectionName, {
        buildYourOwnMinRecheios: p.buildYourOwnMinRecheios,
        buildYourOwnMaxRecheiosIncluded: p.buildYourOwnMaxRecheiosIncluded,
        buildYourOwnPricePerExtraRecheio: p.buildYourOwnPricePerExtraRecheio,
      })

      const mergedGroups = mergeCustomGroupsWithRecheio(p.buildYourOwnCustomGroups, storedGroup)
      const nextTags = appendComplementLibTag([...(p.tags ?? [])], groupId)
      const nextLibIds = [...new Set([...meta.complementGroupIds, groupId])]

      await prisma.product.update({
        where: { id: p.id },
        data: {
          tags: nextTags,
          buildYourOwnCustomGroups: mergedGroups,
        },
      })

      await syncComplementLibraryToProduct(prisma, p.id, nextLibIds, libraryFinal)

      await prisma.productExtra.deleteMany({
        where: { id: { in: legacyIds } },
      })

      productsUpdated += 1
      log(`[normalize-byo] produto "${p.name}" (${p.id})`)
    }
  }

  return { productsUpdated, groupsAppendedToLibrary }
}
