import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

/** Garçom ou PDV abriu a comanda — remove destaque de pedido QR pendente. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id, tenantId: gate.access.tenantId, status: 'OPEN' },
      select: { id: true, qrPendingAt: true },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (!comanda.qrPendingAt) {
      return NextResponse.json({ ok: true, cleared: false })
    }

    await prisma.comanda.update({
      where: { id: comanda.id },
      data: { qrPendingAt: null },
    })

    return NextResponse.json({ ok: true, cleared: true })
  } catch (error) {
    console.error('[comandas ack-qr-pending]', error)
    return NextResponse.json({ error: 'Erro ao confirmar pedido QR' }, { status: 500 })
  }
}
