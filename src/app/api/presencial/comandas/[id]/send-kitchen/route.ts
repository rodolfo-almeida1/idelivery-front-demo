import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { maybeEnqueuePrintAfterSalaoSend } from '@/lib/print-assistant/enqueue-after-send-prep'
import { sendComandaItemsToKitchen } from '@/lib/presencial/presencial-kitchen-order'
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
    const onlyComandaItemIds = Array.isArray(body?.itemIds)
      ? body.itemIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      : undefined

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: { presencialEnviarCozinha: true },
    })
    if (!tenant?.presencialEnviarCozinha) {
      return NextResponse.json(
        { error: 'Envio para cozinha desativado nas configurações do salão' },
        { status: 403 }
      )
    }

    if (gate.access.kind === 'waiter') {
      const garcomFlags = await prisma.tenant.findUnique({
        where: { id: gate.access.tenantId },
        select: { presencialGarcomEnviarCozinha: true },
      })
      if (!garcomFlags?.presencialGarcomEnviarCozinha) {
        return NextResponse.json({ error: 'Garçom não pode enviar à cozinha' }, { status: 403 })
      }
    }

    const result = await prisma.$transaction(
      async (tx) =>
        sendComandaItemsToKitchen(tx, {
          tenantId: gate.access.tenantId,
          comandaId,
          waiterId: gate.access.kind === 'waiter' ? gate.access.waiterId : null,
          onlyComandaItemIds,
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    await maybeEnqueuePrintAfterSalaoSend(gate.access.tenantId, comandaId, {
      orderNumber: result.orderNumber,
      comandaItemIds: result.comandaItemIds,
      station: 'kitchen',
      stationLabel: 'Cozinha',
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'COMANDA_NOT_FOUND') {
        return NextResponse.json({ error: 'Comanda não encontrada ou já fechada' }, { status: 404 })
      }
      if (error.message === 'NO_DRAFT_ITEMS') {
        return NextResponse.json(
          { error: 'Não há itens novos para enviar à cozinha' },
          { status: 400 }
        )
      }
    }
    console.error('[send-kitchen]', error)
    return NextResponse.json({ error: 'Erro ao enviar para cozinha' }, { status: 500 })
  }
}
