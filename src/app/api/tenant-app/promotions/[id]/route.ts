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

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const promotion = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
      select: promotionSelect,
    })
    if (!promotion) return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })
    return NextResponse.json({ promotion })
  } catch (e) {
    console.error('[GET /api/tenant-app/promotions/[id]]', e)
    return NextResponse.json({ error: 'Erro ao carregar promoção' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
    })
    if (!existing) return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })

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

    const startDate = body.startDate != null ? new Date(body.startDate) : undefined
    const endDate = body.endDate != null ? new Date(body.endDate) : undefined
    if (startDate && Number.isNaN(startDate.getTime())) {
      return NextResponse.json({ error: 'Data início inválida' }, { status: 400 })
    }
    if (endDate && Number.isNaN(endDate.getTime())) {
      return NextResponse.json({ error: 'Data fim inválida' }, { status: 400 })
    }
    const s = startDate ?? existing.startDate
    const e = endDate ?? existing.endDate
    if (e <= s) return NextResponse.json({ error: 'Data fim deve ser após início' }, { status: 400 })

    const promotion = await prisma.promotion.update({
      where: { id: params.id },
      data: {
        ...(body.name != null && { name: body.name.trim() }),
        ...(body.description !== undefined && { description: body.description?.trim() || null }),
        ...(body.image !== undefined && { image: body.image?.trim() || null }),
        ...(body.discountType != null && {
          discountType: body.discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE',
        }),
        ...(body.discountValue != null && { discountValue: body.discountValue }),
        ...(body.productIds != null && { productIds: body.productIds }),
        ...(startDate != null && { startDate }),
        ...(endDate != null && { endDate }),
        ...(body.isActive != null && { isActive: body.isActive }),
      },
      select: promotionSelect,
    })
    return NextResponse.json({ promotion })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/promotions/[id]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar promoção' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
    })
    if (!existing) return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })

    await prisma.promotion.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/promotions/[id]]', e)
    return NextResponse.json({ error: 'Erro ao excluir promoção' }, { status: 500 })
  }
}
