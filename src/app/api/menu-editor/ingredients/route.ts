import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { normalizeIngredientUnit } from '@/lib/inventory/ingredient-units'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const ingredients = await prisma.ingredient.findMany({
      where: { tenantId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        unit: true,
        trackStock: true,
        stockQty: true,
        lowStockThreshold: true,
        isActive: true,
        _count: { select: { recipeItems: true } },
      },
    })

    const items = ingredients.map((ing) => ({
      id: ing.id,
      name: ing.name,
      unit: ing.unit,
      trackStock: ing.trackStock,
      stockQty: ing.stockQty,
      lowStockThreshold: ing.lowStockThreshold,
      isActive: ing.isActive,
      recipeCount: ing._count.recipeItems,
      isLowStock:
        ing.trackStock &&
        ing.lowStockThreshold != null &&
        ing.stockQty <= (ing.lowStockThreshold ?? 0),
    }))

    const tracked = items.filter((i) => i.trackStock)
    return NextResponse.json({
      items,
      stats: {
        total: items.length,
        active: items.filter((i) => i.isActive).length,
        tracked: tracked.length,
        lowStock: items.filter((i) => i.isLowStock).length,
        totalQty: tracked.reduce((s, i) => s + i.stockQty, 0),
      },
    })
  } catch (error) {
    console.error('[menu-editor/ingredients GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar insumos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) {
      return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })
    }

    const unit = normalizeIngredientUnit(body.unit)
    const trackStock = typeof body.trackStock === 'boolean' ? body.trackStock : true
    let stockQty = 0
    if (body.stockQty !== undefined) {
      const n = Number(body.stockQty)
      stockQty = Number.isFinite(n) && n >= 0 ? n : 0
    }
    let lowStockThreshold: number | null = 0
    if (body.lowStockThreshold !== undefined && body.lowStockThreshold !== null) {
      const n = Number(body.lowStockThreshold)
      lowStockThreshold = Number.isFinite(n) && n >= 0 ? n : 0
    }

    const ingredient = await prisma.ingredient.create({
      data: {
        tenantId,
        name: name.slice(0, 120),
        unit,
        trackStock,
        stockQty: trackStock ? stockQty : 0,
        lowStockThreshold,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        unit: true,
        trackStock: true,
        stockQty: true,
        lowStockThreshold: true,
        isActive: true,
      },
    })

    return NextResponse.json({ ingredient })
  } catch (error) {
    console.error('[menu-editor/ingredients POST]', error)
    return NextResponse.json({ error: 'Erro ao criar insumo' }, { status: 500 })
  }
}
