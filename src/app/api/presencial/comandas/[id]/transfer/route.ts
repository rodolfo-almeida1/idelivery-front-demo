import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { transferComandaToMesa } from '@/lib/presencial/transfer-comanda-mesa'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const body = await request.json().catch(() => ({}))
    const targetMesaId =
      typeof body.targetMesaId === 'string' ? body.targetMesaId.trim() : ''
    const mergeIfOccupied = Boolean(body.mergeIfOccupied)

    if (!targetMesaId) {
      return NextResponse.json({ error: 'Informe a mesa de destino' }, { status: 400 })
    }

    const result = await prisma.$transaction(
      (tx) =>
        transferComandaToMesa(tx, {
          tenantId: gate.access.tenantId,
          comandaId,
          targetMesaId,
          mergeIfOccupied,
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    const comanda = await prisma.comanda.findFirst({
      where: { id: result.comandaId, tenantId: gate.access.tenantId },
      include: {
        mesa: { select: { id: true, name: true, status: true } },
        items: {
          include: { product: { select: { id: true, name: true, image: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    return NextResponse.json({ ...result, comanda })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'COMANDA_NOT_FOUND') {
        return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
      }
      if (error.message === 'NOT_MESA_COMANDA') {
        return NextResponse.json({ error: 'Só comandas de mesa podem ser transferidas' }, { status: 400 })
      }
      if (error.message === 'MESA_NOT_FOUND') {
        return NextResponse.json({ error: 'Mesa de destino não encontrada' }, { status: 404 })
      }
      if (error.message === 'TARGET_OCCUPIED') {
        return NextResponse.json(
          { error: 'Mesa de destino já tem comanda aberta. Confirme para juntar as comandas.' },
          { status: 409 }
        )
      }
      if (error.message === 'SAME_MESA') {
        return NextResponse.json({ error: 'É a mesma mesa' }, { status: 400 })
      }
    }
    console.error('[comandas/transfer POST]', error)
    return NextResponse.json({ error: 'Erro ao transferir mesa' }, { status: 500 })
  }
}
