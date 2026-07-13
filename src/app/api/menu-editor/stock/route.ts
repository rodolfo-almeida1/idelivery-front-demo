import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const products = await prisma.product.findMany({
      where: { tenantId },
      orderBy: [{ category: { order: 'asc' } }, { order: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        image: true,
        isActive: true,
        trackStock: true,
        stockQty: true,
        lowStockThreshold: true,
        category: { select: { id: true, name: true } },
        variants: { where: { isActive: true }, select: { id: true, name: true } },
      },
    })

    const items = products.map((p) => ({
      id: p.id,
      name: p.name,
      image: p.image,
      isActive: p.isActive,
      trackStock: p.trackStock,
      stockQty: p.stockQty,
      lowStockThreshold: p.lowStockThreshold,
      categoryName: p.category.name,
      categoryId: p.category.id,
      variantCount: p.variants.length,
      typeLabel: p.variants.length > 0 ? 'Com variações' : 'Produto',
    }))

    const tracked = items.filter((i) => i.trackStock)
    const totalQty = tracked.reduce((s, i) => s + (i.stockQty ?? 0), 0)

    return NextResponse.json({
      items,
      stats: {
        total: items.length,
        tracked: tracked.length,
        activeTracked: tracked.filter((i) => i.isActive).length,
        inactiveTracked: tracked.filter((i) => !i.isActive).length,
        totalQty,
      },
    })
  } catch (error) {
    console.error('[menu-editor/stock GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar estoque' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const productId = String(body.productId || '')
    if (!productId) {
      return NextResponse.json({ error: 'productId é obrigatório' }, { status: 400 })
    }

    const existing = await prisma.product.findFirst({
      where: { id: productId, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    const trackStock =
      typeof body.trackStock === 'boolean' ? body.trackStock : existing.trackStock
    let stockQty = existing.stockQty
    if (body.stockQty !== undefined) {
      const n = Number(body.stockQty)
      stockQty = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
    }

    const product = await prisma.product.update({
      where: { id: productId },
      data: {
        trackStock,
        stockQty: trackStock ? stockQty : null,
      },
      select: {
        id: true,
        trackStock: true,
        stockQty: true,
        isActive: true,
      },
    })

    return NextResponse.json({ product })
  } catch (error) {
    console.error('[menu-editor/stock PATCH]', error)
    return NextResponse.json({ error: 'Erro ao atualizar estoque' }, { status: 500 })
  }
}
