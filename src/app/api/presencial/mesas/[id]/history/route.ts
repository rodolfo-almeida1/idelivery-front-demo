import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialEnabled } from '@/lib/presencial/presencial-api-access'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response

    const { id: mesaId } = await params
    const mesa = await prisma.mesa.findFirst({
      where: { id: mesaId, tenantId: gate.access.tenantId },
      select: { id: true, name: true },
    })
    if (!mesa) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }

    const limit = Math.min(
      20,
      Math.max(1, parseInt(request.nextUrl.searchParams.get('limit') ?? '8', 10) || 8)
    )

    const comandas = await prisma.comanda.findMany({
      where: { tenantId: gate.access.tenantId, mesaId, status: 'CLOSED' },
      orderBy: { closedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        total: true,
        subtotal: true,
        discount: true,
        guestCount: true,
        closedAt: true,
        createdAt: true,
        items: {
          select: { quantity: true, product: { select: { name: true } } },
          take: 8,
        },
        _count: { select: { items: true } },
      },
    })

    return NextResponse.json({
      mesa,
      comandas: comandas.map((c) => ({
        id: c.id,
        total: c.total,
        subtotal: c.subtotal,
        discount: c.discount,
        guestCount: c.guestCount,
        closedAt: c.closedAt?.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
        itemsCount: c._count.items,
        itemsPreview: c.items.map((i) => ({
          quantity: i.quantity,
          name: i.product.name,
        })),
      })),
    })
  } catch (error) {
    console.error('[mesas/history GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar histórico' }, { status: 500 })
  }
}
