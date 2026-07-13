import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { parseMenuComplementLibrary } from '@/lib/menu/menu-complement-library'
import {
  buildAssignedGroupsFromSections,
  rebuildCategoryOptionGroupsWithPizzaComplements,
  type PizzaComplementSection,
} from '@/lib/menu/pizza-complement-assignments'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'

async function syncLibraryExtrasToProducts(
  productIds: string[],
  assignedGroups: ReturnType<typeof buildAssignedGroupsFromSections>,
  library: ReturnType<typeof parseMenuComplementLibrary>
) {
  const libraryById = new Map(library.map((g) => [g.id, g]))

  for (const stored of assignedGroups) {
    const lib = stored.libraryGroupId ? libraryById.get(stored.libraryGroupId) : null
    if (!lib || lib.status === 'INACTIVE') continue
    const groupKey = lib.key

    for (const productId of productIds) {
      for (const item of lib.items) {
        const existing = await prisma.productExtra.findFirst({
          where: {
            productId,
            kind: 'GROUP',
            groupKey,
            name: item.name,
          },
        })
        if (existing) {
          await prisma.productExtra.update({
            where: { id: existing.id },
            data: {
              price: item.price,
              isOutOfStock: item.isOutOfStock ?? lib.status === 'OUT_OF_STOCK',
              isActive: lib.status === 'ACTIVE',
            },
          })
        } else {
          await prisma.productExtra.create({
            data: {
              productId,
              name: item.name,
              price: item.price,
              kind: 'GROUP',
              groupKey,
              isOutOfStock: item.isOutOfStock ?? lib.status === 'OUT_OF_STOCK',
              isActive: true,
            },
          })
        }
      }
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const categoryId = body?.categoryId
    const sections = body?.sections

    if (typeof categoryId !== 'string' || !categoryId) {
      return NextResponse.json({ error: 'categoryId inválido' }, { status: 400 })
    }
    if (!Array.isArray(sections)) {
      return NextResponse.json({ error: 'sections inválido' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const normalized: PizzaComplementSection[] = sections
      .map((row: Partial<PizzaComplementSection>) => {
        const scope = row.scope === 'ALL' ? 'ALL' : typeof row.scope === 'string' ? row.scope.trim() : ''
        if (!scope) return null
        const groupIds = Array.isArray(row.groupIds)
          ? row.groupIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : []
        return { scope: scope as PizzaComplementSection['scope'], groupIds }
      })
      .filter((s): s is PizzaComplementSection => s !== null)

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuComplementLibrary: true },
    })
    const library = parseMenuComplementLibrary(tenant?.menuComplementLibrary)

    const existingGroups = Array.isArray(category.defaultOptionGroups)
      ? (category.defaultOptionGroups as StoredOptionGroup[])
      : []

    const updatedGroups = rebuildCategoryOptionGroupsWithPizzaComplements(
      existingGroups,
      normalized,
      library
    )

    const assigned = buildAssignedGroupsFromSections(normalized, library)

    const products = await prisma.product.findMany({
      where: { categoryId, tenantId },
      select: { id: true },
    })
    const productIds = products.map((p) => p.id)

    await prisma.$transaction(async () => {
      await prisma.category.update({
        where: { id: categoryId },
        data: { defaultOptionGroups: updatedGroups },
      })
      if (productIds.length > 0 && assigned.length > 0) {
        await syncLibraryExtrasToProducts(productIds, assigned, library)
      }
    })

    return NextResponse.json({ success: true, sections: normalized })
  } catch (error) {
    console.error('POST /api/menu-editor/pizza-complements', error)
    return NextResponse.json({ error: 'Erro ao salvar complementos' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const categoryId = request.nextUrl.searchParams.get('categoryId')
    if (!categoryId) {
      return NextResponse.json({ error: 'categoryId obrigatório' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
      select: { defaultOptionGroups: true },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { menuComplementLibrary: true },
    })

    return NextResponse.json({
      library: parseMenuComplementLibrary(tenant?.menuComplementLibrary),
      defaultOptionGroups: category.defaultOptionGroups,
    })
  } catch (error) {
    console.error('GET /api/menu-editor/pizza-complements', error)
    return NextResponse.json({ error: 'Erro ao carregar' }, { status: 500 })
  }
}
