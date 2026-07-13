import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import {
  activePizzaSizeNames,
  mergePizzaSizesGroup,
  type PizzaSizeRow,
} from '@/lib/menu/pizza-size-config'

function normalizeSizeName(name: string): string {
  return name.trim()
}

function isSizeVariantGroup(group: string | null | undefined): boolean {
  const g = (group || '').toLowerCase()
  return g === 'tamanho' || g === 'size' || g === '' || !group
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const categoryId = body?.categoryId
    const sizes = body?.sizes

    if (typeof categoryId !== 'string' || !categoryId) {
      return NextResponse.json({ error: 'categoryId inválido' }, { status: 400 })
    }
    if (!Array.isArray(sizes)) {
      return NextResponse.json({ error: 'sizes inválido' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const normalized: (PizzaSizeRow & { previousName?: string })[] = sizes
      .map((item: Partial<PizzaSizeRow & { previousName?: string }>, index: number) => {
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!name) return null
        const counts = Array.isArray(item.allowedFlavorCounts)
          ? item.allowedFlavorCounts.filter((n) => typeof n === 'number' && n >= 1 && n <= 8)
          : [1]
        const previousName =
          typeof item.previousName === 'string' && item.previousName.trim() !== name
            ? item.previousName.trim()
            : undefined
        const row: PizzaSizeRow & { previousName?: string } = {
          id: typeof item.id === 'string' ? item.id : `size-${index}`,
          pdvCode: typeof item.pdvCode === 'string' ? item.pdvCode : '',
          name,
          sliceCount: typeof item.sliceCount === 'string' ? item.sliceCount : '',
          allowedFlavorCounts: counts.length > 0 ? [...new Set(counts)].sort((a, b) => a - b) : [1],
          status: item.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          order: index,
          image:
            typeof item.image === 'string' && item.image.trim() ? item.image.trim() : null,
        }
        if (previousName) row.previousName = previousName
        return row
      })
      .filter((r): r is PizzaSizeRow & { previousName?: string } => r !== null)

    const existingGroups = Array.isArray(category.defaultOptionGroups)
      ? (category.defaultOptionGroups as StoredOptionGroup[])
      : []

    const previousNames = new Set<string>()
    const prevGroup = existingGroups.find((g) => g.key === '__pizza_sizes__') as
      | (StoredOptionGroup & { pizzaSizeItems?: PizzaSizeRow[] })
      | undefined
    if (Array.isArray(prevGroup?.pizzaSizeItems)) {
      for (const s of prevGroup.pizzaSizeItems) {
        if (s.name?.trim()) previousNames.add(normalizeSizeName(s.name))
      }
    }

    const products = await prisma.product.findMany({
      where: { categoryId, tenantId },
      include: { variants: true },
    })

    for (const p of products) {
      for (const v of p.variants) {
        if (isSizeVariantGroup(v.variantGroup)) {
          previousNames.add(normalizeSizeName(v.name))
        }
      }
    }

    const newActiveNames = activePizzaSizeNames(normalized)
    const newAllNames = normalized.map((s) => normalizeSizeName(s.name))
    const newNameSet = new Set(newAllNames)

    await prisma.$transaction(async (tx) => {
      const updatedGroups = mergePizzaSizesGroup(existingGroups, normalized)
      await tx.category.update({
        where: { id: categoryId },
        data: { defaultOptionGroups: updatedGroups },
      })

      for (const product of products) {
        const sizeVariants = product.variants.filter((v) => isSizeVariantGroup(v.variantGroup))
        const byName = new Map(sizeVariants.map((v) => [normalizeSizeName(v.name), v]))

        for (const size of normalized) {
          const name = normalizeSizeName(size.name)
          const shouldBeActive = size.status === 'ACTIVE'

          if (size.previousName) {
            const prevKey = normalizeSizeName(size.previousName)
            const renamed = byName.get(prevKey)
            if (renamed && prevKey !== name) {
              await tx.productVariant.update({
                where: { id: renamed.id },
                data: { name: size.name.trim(), isActive: shouldBeActive },
              })
              byName.delete(prevKey)
              continue
            }
          }

          const existing = byName.get(name)

          if (existing) {
            if (existing.isActive !== shouldBeActive) {
              await tx.productVariant.update({
                where: { id: existing.id },
                data: { isActive: shouldBeActive },
              })
            }
            byName.delete(name)
            continue
          }

          if (shouldBeActive) {
            await tx.productVariant.create({
              data: {
                productId: product.id,
                name: size.name.trim(),
                variantGroup: 'Tamanho',
                price: 0,
                isActive: true,
              },
            })
          }
        }

        for (const [, variant] of byName) {
          if (!newNameSet.has(normalizeSizeName(variant.name))) {
            await tx.productVariant.update({
              where: { id: variant.id },
              data: { isActive: false },
            })
          }
        }
      }
    })

    return NextResponse.json({
      success: true,
      sizes: normalized,
      activeNames: newActiveNames,
    })
  } catch (error) {
    console.error('POST /api/menu-editor/pizza-sizes', error)
    return NextResponse.json({ error: 'Erro ao salvar tamanhos' }, { status: 500 })
  }
}
