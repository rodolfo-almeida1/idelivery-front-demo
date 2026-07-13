import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { normalizeIngredientUnit } from '@/lib/inventory/ingredient-units'

type RouteParams = { params: Promise<{ id: string }> }

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id } = await params
    const existing = await prisma.ingredient.findFirst({
      where: { id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Insumo não encontrado' }, { status: 404 })
    }

    const body = await request.json()
    const data: {
      name?: string
      unit?: string
      trackStock?: boolean
      stockQty?: number
      lowStockThreshold?: number | null
      isActive?: boolean
    } = {}

    if (typeof body.name === 'string' && body.name.trim()) {
      data.name = body.name.trim().slice(0, 120)
    }
    if (body.unit !== undefined) {
      data.unit = normalizeIngredientUnit(body.unit)
    }
    if (typeof body.trackStock === 'boolean') {
      data.trackStock = body.trackStock
    }
    if (typeof body.isActive === 'boolean') {
      data.isActive = body.isActive
    }
    if (body.stockQty !== undefined) {
      const n = Number(body.stockQty)
      data.stockQty = Number.isFinite(n) && n >= 0 ? n : 0
    }
    if (body.lowStockThreshold !== undefined) {
      if (body.lowStockThreshold === null) {
        data.lowStockThreshold = null
      } else {
        const n = Number(body.lowStockThreshold)
        data.lowStockThreshold = Number.isFinite(n) && n >= 0 ? n : 0
      }
    }

    const trackStock = data.trackStock ?? existing.trackStock
    if (!trackStock) {
      data.stockQty = 0
    }

    const ingredient = await prisma.ingredient.update({
      where: { id },
      data,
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
    console.error('[menu-editor/ingredients PATCH]', error)
    return NextResponse.json({ error: 'Erro ao atualizar insumo' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id } = await params
    const existing = await prisma.ingredient.findFirst({
      where: { id, tenantId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Insumo não encontrado' }, { status: 404 })
    }

    await prisma.ingredient.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[menu-editor/ingredients DELETE]', error)
    return NextResponse.json({ error: 'Erro ao excluir insumo' }, { status: 500 })
  }
}
