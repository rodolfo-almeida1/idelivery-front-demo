import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId: effectiveTenantId } = await getSessionWithTenant(request)
    if (!session?.user || !effectiveTenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const tenantId = request.nextUrl.searchParams.get('tenantId') || effectiveTenantId
    if (tenantId !== effectiveTenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
    }
    const promotions = await prisma.promotion.findMany({
      where: { tenantId },
      orderBy: { startDate: 'desc' },
    })
    const allProductIds = [...new Set(promotions.flatMap((p) => p.productIds))]
    const productRows =
      allProductIds.length > 0
        ? await prisma.product.findMany({
            where: { tenantId, id: { in: allProductIds } },
            select: { id: true, name: true, image: true, price: true, comparePrice: true, isActive: true },
          })
        : []
    const productMap = Object.fromEntries(productRows.map((r) => [r.id, r]))
    const promotionsWithProducts = promotions.map((p) => ({
      ...p,
      products: p.productIds.map((id) => productMap[id]).filter(Boolean),
    }))
    return NextResponse.json({ promotions: promotionsWithProducts })
  } catch (error) {
    console.error('Error fetching promotions:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar promoções' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const body = await request.json()
    const { name, description, image, discountType, discountValue, productIds, startDate, endDate, isActive } = body
    if (!name || !discountType || discountValue == null || !startDate || !endDate) {
      return NextResponse.json(
        { error: 'Nome, tipo de desconto, valor, data início e fim são obrigatórios' },
        { status: 400 }
      )
    }
    const promotion = await prisma.promotion.create({
      data: {
        tenantId,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        image: image || null,
        discountType: discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
        discountValue: parseFloat(String(discountValue)) || 0,
        productIds: Array.isArray(productIds) ? productIds : [],
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        isActive: isActive !== false,
      },
    })
    return NextResponse.json({ promotion }, { status: 201 })
  } catch (error) {
    console.error('Error creating promotion:', error)
    return NextResponse.json(
      { error: 'Erro ao criar promoção' },
      { status: 500 }
    )
  }
}
