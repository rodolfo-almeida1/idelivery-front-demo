import type { PrismaClient } from '@prisma/client'
import { parseProductEditorMeta } from '@/lib/menu/product-editor-meta'
import {
  parsePizzaComplementSections,
  type PizzaComplementSection,
} from '@/lib/menu/pizza-complement-assignments'

export type ComplementLibraryProductRef = {
  id: string
  name: string
  categoryName: string
}

export type ComplementLibraryPizzaRef = {
  categoryId: string
  categoryName: string
  /** 'ALL' ou nome do tamanho */
  scope: string
}

export type ComplementLibraryUsageEntry = {
  products: ComplementLibraryProductRef[]
  pizza: ComplementLibraryPizzaRef[]
}

export type ComplementLibraryUsageIndex = Record<string, ComplementLibraryUsageEntry>

function emptyEntry(): ComplementLibraryUsageEntry {
  return { products: [], pizza: [] }
}

function addProduct(
  index: ComplementLibraryUsageIndex,
  groupId: string,
  ref: ComplementLibraryProductRef
) {
  const entry = index[groupId] ?? emptyEntry()
  if (entry.products.some((p) => p.id === ref.id)) return
  entry.products.push(ref)
  index[groupId] = entry
}

function addPizza(
  index: ComplementLibraryUsageIndex,
  groupId: string,
  ref: ComplementLibraryPizzaRef
) {
  const entry = index[groupId] ?? emptyEntry()
  const key = `${ref.categoryId}:${ref.scope}`
  if (entry.pizza.some((p) => `${p.categoryId}:${p.scope}` === key)) return
  entry.pizza.push(ref)
  index[groupId] = entry
}

function collectFromPizzaSections(
  index: ComplementLibraryUsageIndex,
  categoryId: string,
  categoryName: string,
  sections: PizzaComplementSection[]
) {
  for (const section of sections) {
    const scopeLabel = section.scope === 'ALL' ? 'todos os tamanhos' : section.scope
    for (const groupId of section.groupIds) {
      addPizza(index, groupId, {
        categoryId,
        categoryName,
        scope: scopeLabel,
      })
    }
  }
}

function forEachRawOptionGroup(raw: unknown, fn: (row: Record<string, unknown>) => void) {
  if (!Array.isArray(raw)) return
  for (const row of raw) {
    if (row && typeof row === 'object') fn(row as Record<string, unknown>)
  }
}

function collectFromRawGroups(
  index: ComplementLibraryUsageIndex,
  categoryId: string,
  categoryName: string,
  raw: unknown,
  product?: ComplementLibraryProductRef
) {
  forEachRawOptionGroup(raw, (g) => {
    const libId = typeof g.libraryGroupId === 'string' ? g.libraryGroupId : ''
    if (!libId) return
    if (product) addProduct(index, libId, product)
    const scopes = Array.isArray(g.pizzaSizeScopes)
      ? g.pizzaSizeScopes.filter((s): s is string => typeof s === 'string' && s.length > 0)
      : []
    for (const scope of scopes) {
      addPizza(index, libId, {
        categoryId,
        categoryName,
        scope: scope === 'ALL' ? 'todos os tamanhos' : scope,
      })
    }
  })
}

/**
 * Mapeia cada grupo da biblioteca aos produtos/categorias que o utilizam.
 */
export async function buildComplementLibraryUsageIndex(
  prisma: PrismaClient,
  tenantId: string
): Promise<ComplementLibraryUsageIndex> {
  const index: ComplementLibraryUsageIndex = {}

  const products = await prisma.product.findMany({
    where: { tenantId },
    select: {
      id: true,
      name: true,
      tags: true,
      category: { select: { id: true, name: true } },
      buildYourOwnCustomGroups: true,
    },
  })

  for (const p of products) {
    const ref: ComplementLibraryProductRef = {
      id: p.id,
      name: p.name,
      categoryName: p.category.name,
    }
    const meta = parseProductEditorMeta(p.tags ?? [], false)
    for (const groupId of meta.complementGroupIds) {
      addProduct(index, groupId, ref)
    }
    collectFromRawGroups(index, p.category.id, p.category.name, p.buildYourOwnCustomGroups, ref)
  }

  const categories = await prisma.category.findMany({
    where: { tenantId },
    select: { id: true, name: true, defaultOptionGroups: true },
  })

  for (const cat of categories) {
    const sections = parsePizzaComplementSections(cat.defaultOptionGroups, [])
    if (sections.some((s) => s.groupIds.length > 0)) {
      collectFromPizzaSections(index, cat.id, cat.name, sections)
    }
    collectFromRawGroups(index, cat.id, cat.name, cat.defaultOptionGroups)
  }

  return index
}

export function formatComplementUsageSummary(entry: ComplementLibraryUsageEntry | undefined): string {
  if (!entry) return 'Não usado em nenhum produto'
  const parts: string[] = []
  if (entry.products.length > 0) {
    const names = entry.products.map((p) => p.name)
    if (names.length === 1) parts.push(`Produto: ${names[0]}`)
    else if (names.length === 2) parts.push(`Produtos: ${names.join(', ')}`)
    else parts.push(`Produtos: ${names[0]}, ${names[1]} +${names.length - 2}`)
  }
  if (entry.pizza.length > 0) {
    const pizzaLabels = entry.pizza.map((p) =>
      p.scope === 'todos os tamanhos'
        ? `${p.categoryName} (todos os tamanhos)`
        : `${p.categoryName} (${p.scope})`
    )
    if (pizzaLabels.length === 1) parts.push(`Pizza: ${pizzaLabels[0]}`)
    else if (pizzaLabels.length === 2) parts.push(`Pizza: ${pizzaLabels.join(' · ')}`)
    else parts.push(`Pizza: ${pizzaLabels[0]} +${pizzaLabels.length - 1}`)
  }
  return parts.length > 0 ? parts.join(' · ') : 'Não usado em nenhum produto'
}
