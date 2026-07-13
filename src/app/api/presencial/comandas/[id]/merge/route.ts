import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { mergeComandas } from '@/lib/presencial/merge-comandas'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: targetComandaId } = await params
    const body = await request.json().catch(() => ({}))
    const sourceComandaId =
      typeof body.sourceComandaId === 'string' ? body.sourceComandaId.trim() : ''

    if (!sourceComandaId) {
      return NextResponse.json({ error: 'Informe a comanda de origem' }, { status: 400 })
    }

    const result = await prisma.$transaction(
      (tx) =>
        mergeComandas(tx, {
          tenantId: gate.access.tenantId,
          targetComandaId,
          sourceComandaId,
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    const comanda = await prisma.comanda.findFirst({
      where: { id: result.targetComandaId, tenantId: gate.access.tenantId },
      include: {
        mesa: { select: { id: true, name: true, status: true } },
        items: {
          include: { product: { select: { id: true, name: true, image: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    const subtotal = comanda?.items.reduce((s, i) => s + i.totalPrice, 0) ?? 0
    return NextResponse.json({
      ...result,
      comanda: comanda
        ? {
            ...comanda,
            subtotal,
            total: Math.max(0, subtotal - comanda.discount),
          }
        : null,
    })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'COMANDA_NOT_FOUND') {
        return NextResponse.json({ error: 'Comanda não encontrada ou fechada' }, { status: 404 })
      }
      if (error.message === 'SAME_COMANDA') {
        return NextResponse.json({ error: 'Não é possível juntar a mesma comanda' }, { status: 400 })
      }
    }
    console.error('[comandas/merge POST]', error)
    return NextResponse.json({ error: 'Erro ao juntar comandas' }, { status: 500 })
  }
}
