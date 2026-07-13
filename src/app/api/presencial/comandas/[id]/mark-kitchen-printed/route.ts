import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'

/** Marca itens da rodada como impressos na cozinha (após print térmico). */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId } = await params
    const body = await request.json().catch(() => ({}))
    const itemIds = Array.isArray(body.itemIds)
      ? body.itemIds.filter((x: unknown) => typeof x === 'string')
      : null

    const now = new Date()
    const result = await prisma.comandaItem.updateMany({
      where: {
        comandaId,
        comanda: { tenantId: gate.access.tenantId },
        kitchenStatus: { in: ['SENT', 'PREPARING', 'READY'] },
        kitchenPrintedAt: null,
        ...(itemIds && itemIds.length > 0 ? { id: { in: itemIds } } : {}),
      },
      data: { kitchenPrintedAt: now },
    })

    return NextResponse.json({ marked: result.count })
  } catch (error) {
    console.error('[mark-kitchen-printed]', error)
    return NextResponse.json({ error: 'Erro ao marcar impressão' }, { status: 500 })
  }
}
