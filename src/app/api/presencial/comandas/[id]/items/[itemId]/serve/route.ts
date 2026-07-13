import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { loadComandaDetailForApi } from '@/lib/presencial/serialize-comanda-api'

/** Garçom confirma que o item pronto foi levado à mesa. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId, itemId } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
      select: { id: true, status: true },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (comanda.status === 'CLOSED') {
      return NextResponse.json({ error: 'Comanda fechada' }, { status: 400 })
    }

    const item = await prisma.comandaItem.findFirst({
      where: { id: itemId, comandaId },
      select: { id: true, kitchenStatus: true },
    })
    if (!item) {
      return NextResponse.json({ error: 'Item não encontrado' }, { status: 404 })
    }
    if (item.kitchenStatus !== 'READY') {
      return NextResponse.json(
        { error: 'Só é possível marcar como servido itens com status Pronto' },
        { status: 400 }
      )
    }

    await prisma.comandaItem.update({
      where: { id: itemId },
      data: { kitchenStatus: 'SERVED' },
    })
    await prisma.comanda.update({
      where: { id: comandaId },
      data: { updatedAt: new Date() },
    })

    const detail = await loadComandaDetailForApi(gate.access.tenantId, comandaId)
    return NextResponse.json({ ok: true, comanda: detail })
  } catch (error) {
    console.error('[comanda item serve]', error)
    return NextResponse.json({ error: 'Erro ao marcar item como servido' }, { status: 500 })
  }
}
