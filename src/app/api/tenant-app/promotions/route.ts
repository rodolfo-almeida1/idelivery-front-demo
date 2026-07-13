import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

const promotionSelect = {
  id: true,
  name: true,
  description: true,
  image: true,
  discountType: true,
  discountValue: true,
  productIds: true,
  startDate: true,
  endDate: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const promotions = await prisma.promotion.findMany({
      where: { tenantId: auth.tenantId },
      select: promotionSelect,
      orderBy: { startDate: 'desc' },
    })
    return NextResponse.json({ promotions })
  } catch (e) {
    console.error('[GET /api/tenant-app/promotions]', e)
    return NextResponse.json({ error: 'Erro ao carregar promoções' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      description?: string | null
      image?: string | null
      discountType?: string
      discountValue?: number
      productIds?: string[]
      startDate?: string
      endDate?: string
      isActive?: boolean
    }

    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
    if (!body.startDate || !body.endDate) {
      return NextResponse.json({ error: 'Datas de início e fim obrigatórias' }, { status: 400 })
    }
    if (body.discountValue == null || body.discountValue < 0) {
      return NextResponse.json({ error: 'Valor do desconto inválido' }, { status: 400 })
    }

    const startDate = new Date(body.startDate)
    const endDate = new Date(body.endDate)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return NextResponse.json({ error: 'Datas inválidas' }, { status: 400 })
    }
    if (endDate <= startDate) {
      return NextResponse.json({ error: 'Data fim deve ser após início' }, { status: 400 })
    }

    const promotion = await prisma.promotion.create({
      data: {
        tenantId: auth.tenantId,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        image: body.image?.trim() || null,
        discountType: body.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
        discountValue: body.discountValue,
        productIds: Array.isArray(body.productIds) ? body.productIds : [],
        startDate,
        endDate,
        isActive: body.isActive !== false,
      },
      select: promotionSelect,
    })
    return NextResponse.json({ promotion }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/promotions]', e)
    return NextResponse.json({ error: 'Erro ao criar promoção' }, { status: 500 })
  }
}
