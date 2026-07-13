import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { loadComandaDetailForApi } from '@/lib/presencial/serialize-comanda-api'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const now = new Date()

    const updated = await prisma.$transaction(async (tx) => {
      const comanda = await tx.comanda.findFirst({
        where: { id: comandaId, tenantId: gate.access.tenantId, status: 'OPEN' },
        select: { id: true, mesaId: true },
      })
      if (!comanda) throw new Error('COMANDA_NOT_FOUND')

      await tx.comanda.update({
        where: { id: comanda.id },
        data: { billRequestedAt: now },
      })

      if (comanda.mesaId) {
        await tx.mesa.updateMany({
          where: { id: comanda.mesaId, tenantId: gate.access.tenantId },
          data: { status: 'BILL_REQUESTED' },
        })
      }

      return comanda.id
    })

    const comanda = await loadComandaDetailForApi(gate.access.tenantId, updated)
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }

    return NextResponse.json({ comanda, billRequestedAt: now.toISOString() })
  } catch (error) {
    if (error instanceof Error && error.message === 'COMANDA_NOT_FOUND') {
      return NextResponse.json({ error: 'Comanda não encontrada ou já fechada' }, { status: 404 })
    }
    console.error('[request-bill]', error)
    return NextResponse.json({ error: 'Erro ao pedir conta' }, { status: 500 })
  }
}
