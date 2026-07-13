import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { maybeEnqueuePrintAfterSalaoSend } from '@/lib/print-assistant/enqueue-after-send-prep'
import { sendComandaItemsToPrepStation } from '@/lib/presencial/presencial-prep-order'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { canTenantSendSalaoPrep } from '@/lib/tenant/kitchen-panel'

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
      select: {
        presencialBarEnabled: true,
        presencialEnviarCozinha: true,
        kitchenEnabled: true,
      },
    })
    if (!tenant?.presencialBarEnabled) {
      return NextResponse.json(
        { error: 'Copa/bar desativado nas configurações do salão' },
        { status: 403 }
      )
    }
    if (
      !canTenantSendSalaoPrep({
        kitchenEnabled: tenant.kitchenEnabled,
        presencialEnviarCozinha: tenant.presencialEnviarCozinha,
        presencialBarEnabled: tenant.presencialBarEnabled,
      })
    ) {
      return NextResponse.json(
        {
          error:
            'Painel de preparo (KDS) desativado. Em Config. do salão, ative o painel KDS na seção Cozinha e salve.',
        },
        { status: 403 }
      )
    }

    if (gate.access.kind === 'waiter') {
      const garcomFlags = await prisma.tenant.findUnique({
        where: { id: gate.access.tenantId },
        select: { presencialGarcomEnviarBar: true },
      })
      if (!garcomFlags?.presencialGarcomEnviarBar) {
        return NextResponse.json({ error: 'Garçom não pode enviar à copa' }, { status: 403 })
      }
    }

    const result = await prisma.$transaction(
      async (tx) =>
        sendComandaItemsToPrepStation(tx, {
          tenantId: gate.access.tenantId,
          comandaId,
          station: 'bar',
          stationLabel: 'Bar / Copa',
          waiterId: gate.access.kind === 'waiter' ? gate.access.waiterId : null,
          onlyComandaItemIds,
          trustExplicitSelection: Boolean(onlyComandaItemIds?.length),
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    await maybeEnqueuePrintAfterSalaoSend(gate.access.tenantId, comandaId, {
      orderNumber: result.orderNumber,
      comandaItemIds: result.comandaItemIds,
      station: 'bar',
      stationLabel: 'Bar / Copa',
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'COMANDA_NOT_FOUND') {
        return NextResponse.json({ error: 'Comanda não encontrada ou fechada' }, { status: 404 })
      }
      if (error.message === 'NO_DRAFT_ITEMS') {
        return NextResponse.json(
          { error: 'Não há itens novos para enviar à copa' },
          { status: 400 }
        )
      }
    }
    console.error('[send-bar]', error)
    return NextResponse.json({ error: 'Erro ao enviar para copa' }, { status: 500 })
  }
}
