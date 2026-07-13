import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import type { StoredOptionGroup } from '@/lib/menu/menu-templates'
import {
  collectPizzaOptionsFromProductExtras,
  mergePizzaOptionRows,
  mergePizzaOptionItemsGroup,
  normalizePizzaOptionName,
  parsePizzaOptionItemsFromGroup,
  pizzaOptionRowToDisplay,
  type PizzaOptionRow,
} from '@/lib/menu/pizza-option-config'
import { normalizeOptionGroupKey } from '@/lib/menu/normalize-option-groups'

const ALLOWED_GROUP_KEYS = new Set(['borda', 'massa', 'adicionais'])

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const categoryId = request.nextUrl.searchParams.get('categoryId')?.trim()
    const groupKey = request.nextUrl.searchParams.get('groupKey')?.trim() || ''

    if (!categoryId) {
      return NextResponse.json({ error: 'categoryId inválido' }, { status: 400 })
    }
    if (!ALLOWED_GROUP_KEYS.has(groupKey)) {
      return NextResponse.json({ error: 'groupKey inválido' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
      select: { defaultOptionGroups: true },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const groups = Array.isArray(category.defaultOptionGroups)
      ? (category.defaultOptionGroups as StoredOptionGroup[])
      : []
    const group = groups.find((g) => g.key === groupKey)
    const fromCategory = parsePizzaOptionItemsFromGroup(group)

    const products = await prisma.product.findMany({
      where: { categoryId, tenantId },
      select: {
        extras: {
          where: { kind: 'GROUP', groupKey },
          select: { name: true, price: true, groupKey: true, kind: true, isActive: true },
        },
      },
    })

    const fromExtras = collectPizzaOptionsFromProductExtras(products, groupKey)
    const merged = mergePizzaOptionRows(fromCategory, fromExtras)
    const legacyOnly = fromCategory.length === 0 && fromExtras.length > 0

    return NextResponse.json({
      items: merged.map(pizzaOptionRowToDisplay),
      legacyOnly,
    })
  } catch (error) {
    console.error('GET /api/menu-editor/pizza-options', error)
    return NextResponse.json({ error: 'Erro ao carregar opções' }, { status: 500 })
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
    const groupKey = typeof body?.groupKey === 'string' ? body.groupKey : ''
    const groupTitle = typeof body?.groupTitle === 'string' ? body.groupTitle.trim() : ''
    const itemsRaw = body?.items

    if (typeof categoryId !== 'string' || !categoryId) {
      return NextResponse.json({ error: 'categoryId inválido' }, { status: 400 })
    }
    if (!ALLOWED_GROUP_KEYS.has(groupKey)) {
      return NextResponse.json({ error: 'groupKey inválido' }, { status: 400 })
    }
    if (!Array.isArray(itemsRaw)) {
      return NextResponse.json({ error: 'items inválido' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const existingGroups = Array.isArray(category.defaultOptionGroups)
      ? (category.defaultOptionGroups as StoredOptionGroup[])
      : []

    const prevGroup = existingGroups.find((g) => g.key === groupKey) as
      | (StoredOptionGroup & { pizzaOptionItems?: PizzaOptionRow[] })
      | undefined
    const prevById = new Map(
      (Array.isArray(prevGroup?.pizzaOptionItems) ? prevGroup.pizzaOptionItems : []).map((i) => [
        i.id,
        i,
      ])
    )

    const normalized: (PizzaOptionRow & { previousName?: string })[] = itemsRaw
      .map((item: Partial<PizzaOptionRow & { previousName?: string }>, index: number) => {
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!name) return null
        const price = Number(item.price)
        const prev = typeof item.id === 'string' ? prevById.get(item.id) : undefined
        const previousName =
          prev && normalizePizzaOptionName(prev.name) !== normalizePizzaOptionName(name)
            ? prev.name
            : undefined
        const row: PizzaOptionRow & { previousName?: string } = {
          id: typeof item.id === 'string' ? item.id : `opt-${Date.now()}-${index}`,
          name,
          price: Number.isFinite(price) && price >= 0 ? price : 0,
          status: item.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
          order: index,
        }
        if (previousName) row.previousName = previousName
        return row
      })
      .filter((r): r is PizzaOptionRow & { previousName?: string } => r !== null)

    const groupKeyNorm = normalizeOptionGroupKey(groupKey)
    const listedNames = new Set(normalized.map((i) => normalizePizzaOptionName(i.name)))

    const products = await prisma.product.findMany({
      where: { categoryId, tenantId },
      include: { extras: true },
    })

    await prisma.$transaction(async (tx) => {
      const updatedGroups = mergePizzaOptionItemsGroup(existingGroups, groupKey, normalized, {
        title: groupTitle || prevGroup?.name || groupKey,
      })

      await tx.category.update({
        where: { id: categoryId },
        data: { defaultOptionGroups: updatedGroups },
      })

      for (const product of products) {
        const groupExtras = product.extras.filter(
          (e) =>
            e.kind === 'GROUP' && normalizeOptionGroupKey(e.groupKey) === groupKeyNorm
        )
        const byName = new Map(groupExtras.map((e) => [normalizePizzaOptionName(e.name), e]))

        for (const item of normalized) {
          const name = item.name.trim()
          const nameKey = normalizePizzaOptionName(name)
          const isActive = item.status === 'ACTIVE'

          if (item.previousName) {
            const prevKey = normalizePizzaOptionName(item.previousName)
            const renamed = byName.get(prevKey)
            if (renamed && prevKey !== nameKey) {
              await tx.productExtra.update({
                where: { id: renamed.id },
                data: { name, price: item.price, isActive },
              })
              byName.delete(prevKey)
              continue
            }
          }

          const existing = byName.get(nameKey)
          if (existing) {
            await tx.productExtra.update({
              where: { id: existing.id },
              data: { name, price: item.price, isActive },
            })
            byName.delete(nameKey)
            continue
          }

          if (isActive) {
            await tx.productExtra.create({
              data: {
                productId: product.id,
                name,
                price: item.price,
                kind: 'GROUP',
                groupKey,
                isActive: true,
              },
            })
          }
        }

        for (const [, extra] of byName) {
          if (!listedNames.has(normalizePizzaOptionName(extra.name))) {
            await tx.productExtra.update({
              where: { id: extra.id },
              data: { isActive: false },
            })
          }
        }
      }
    })

    return NextResponse.json({ success: true, items: normalized })
  } catch (error) {
    console.error('POST /api/menu-editor/pizza-options', error)
    return NextResponse.json({ error: 'Erro ao salvar opções' }, { status: 500 })
  }
}
