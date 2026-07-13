import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const promotion = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!promotion) {
      return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })
    }
    return NextResponse.json({ promotion })
  } catch (error) {
    console.error('Error fetching promotion:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar promoção' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const existing = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })
    }
    const body = await request.json()
    const { name, description, image, discountType, discountValue, productIds, startDate, endDate, isActive } = body
    const promotion = await prisma.promotion.update({
      where: { id: params.id },
      data: {
        ...(name != null && { name: String(name).trim() }),
        ...(description != null && { description: description ? String(description).trim() : null }),
        ...(image != null && { image: image || null }),
        ...(discountType != null && { discountType: discountType === 'FIXED' ? 'FIXED' : 'PERCENTAGE' }),
        ...(discountValue != null && { discountValue: parseFloat(String(discountValue)) || 0 }),
        ...(productIds != null && { productIds: Array.isArray(productIds) ? productIds : [] }),
        ...(startDate != null && { startDate: new Date(startDate) }),
        ...(endDate != null && { endDate: new Date(endDate) }),
        ...(isActive != null && { isActive: !!isActive }),
      },
    })
    return NextResponse.json({ promotion })
  } catch (error) {
    console.error('Error updating promotion:', error)
    return NextResponse.json(
      { error: 'Erro ao atualizar promoção' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const existing = await prisma.promotion.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Promoção não encontrada' }, { status: 404 })
    }
    await prisma.promotion.delete({ where: { id: params.id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting promotion:', error)
    return NextResponse.json(
      { error: 'Erro ao excluir promoção' },
      { status: 500 }
    )
  }
}
