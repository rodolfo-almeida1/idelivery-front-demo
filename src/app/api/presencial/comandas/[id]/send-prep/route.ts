import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { enqueuePrintJobsAfterSendPrep } from '@/lib/print-assistant/enqueue-after-send-prep'
import { sendComandaItemsToPrepStation } from '@/lib/presencial/presencial-prep-order'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { canTenantSendSalaoPrep } from '@/lib/tenant/kitchen-panel'

/**
 * Envia itens DRAFT para todas as estações ativas (cozinha, bar, churrasqueira…)
 * conforme prepStationSlug do item.
 */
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
    const targetStation =
      typeof body?.station === 'string' && body.station.trim().length > 0
        ? body.station.trim()
        : undefined

    const tenant = await prisma.tenant.findUnique({
      where: { id: gate.access.tenantId },
      select: {
        presencialEnviarCozinha: true,
        presencialBarEnabled: true,
        kitchenEnabled: true,
        presencialGarcomEnviarCozinha: true,
        presencialGarcomEnviarBar: true,
        presencialImprimirComanda: true,
        printAssistantEnabled: true,
      },
    })

    if (
      !tenant ||
      !canTenantSendSalaoPrep({
        kitchenEnabled: tenant.kitchenEnabled,
        presencialEnviarCozinha: tenant.presencialEnviarCozinha,
        presencialBarEnabled: tenant.presencialBarEnabled,
      })
    ) {
      return NextResponse.json(
        {
          error:
            'Painel de preparo (KDS) desativado. Em Config. do salão, ative ao menos uma estação de preparo.',
        },
        { status: 403 }
      )
    }

    const waiterId = gate.access.kind === 'waiter' ? gate.access.waiterId : null

    // Garçom: verifica se pode enviar (qualquer estação)
    if (gate.access.kind === 'waiter') {
      const canSend =
        (tenant.presencialGarcomEnviarCozinha && tenant.presencialEnviarCozinha) ||
        (tenant.presencialGarcomEnviarBar && tenant.presencialBarEnabled)
      if (!canSend) {
        return NextResponse.json({ error: 'Garçom não tem permissão para enviar à produção' }, { status: 403 })
      }
    }

    // Busca estações ativas da loja (inclui as dinâmicas)
    const stations = await prisma.prepStation.findMany({
      where: { tenantId: gate.access.tenantId, isActive: true },
      orderBy: { sortOrder: 'asc' },
    })

    // Se não há estações cadastradas ainda → usa lógica legada (kitchen/bar)
    const stationsToSend =
      stations.length > 0
        ? stations.filter((s) => {
            if (gate.access.kind !== 'waiter') return true
            return s.garcomCanSend
          })
        : [
            ...(tenant.presencialEnviarCozinha ? [{ slug: 'kitchen', name: 'Cozinha' }] : []),
            ...(tenant.presencialBarEnabled ? [{ slug: 'bar', name: 'Bar / Copa' }] : []),
          ]

    if (stationsToSend.length === 0) {
      return NextResponse.json({ error: 'Nenhuma estação de preparo disponível' }, { status: 403 })
    }

    const results: Array<Awaited<ReturnType<typeof sendComandaItemsToPrepStation>>> = []

    await prisma.$transaction(
      async (tx) => {
        const stationsLoop = targetStation
          ? stationsToSend.filter((s) => s.slug === targetStation)
          : stationsToSend

        if (targetStation && stationsLoop.length === 0) {
          throw new Error('STATION_NOT_AVAILABLE')
        }

        let remainingIds = onlyComandaItemIds ? [...onlyComandaItemIds] : undefined

        for (const station of stationsLoop) {
          try {
            const idsForStation = remainingIds?.length ? remainingIds : onlyComandaItemIds
            const result = await sendComandaItemsToPrepStation(tx, {
              tenantId: gate.access.tenantId,
              comandaId,
              station: station.slug,
              stationLabel: station.name,
              waiterId,
              onlyComandaItemIds: idsForStation,
              trustExplicitSelection: Boolean(
                targetStation && idsForStation?.length
              ),
            })
            results.push(result)
            if (remainingIds?.length) {
              const sent = new Set(result.comandaItemIds)
              remainingIds = remainingIds.filter((id) => !sent.has(id))
            }
          } catch (e) {
            if (!(e instanceof Error && e.message === 'NO_DRAFT_ITEMS')) throw e
          }
        }

        // Itens selecionados sem destino no cardápio → primeira estação (cozinha ou a primeira ativa)
        if (remainingIds?.length) {
          const fallback =
            stationsToSend.find((s) => s.slug === 'kitchen') ?? stationsToSend[0]
          if (fallback) {
            const result = await sendComandaItemsToPrepStation(tx, {
              tenantId: gate.access.tenantId,
              comandaId,
              station: fallback.slug,
              stationLabel: fallback.name,
              waiterId,
              onlyComandaItemIds: remainingIds,
              trustExplicitSelection: true,
            })
            results.push(result)
          }
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    if (results.length === 0) {
      return NextResponse.json(
        { error: 'Não há itens novos para enviar à produção' },
        { status: 400 }
      )
    }

    if (tenant.printAssistantEnabled === true) {
      const stationRows = stations.map((s) => ({
        slug: s.slug,
        name: s.name,
        printerEnabled: s.printerEnabled === true,
      }))
      await enqueuePrintJobsAfterSendPrep(gate.access.tenantId, comandaId, results, {
        presencialImprimirComanda: tenant.presencialImprimirComanda === true,
        stations: stationRows,
      })
    }

    return NextResponse.json({ ok: true, batches: results })
  } catch (error) {
    if (error instanceof Error && error.message === 'STATION_NOT_AVAILABLE') {
      return NextResponse.json({ error: 'Estação de preparo não disponível' }, { status: 403 })
    }
    if (error instanceof Error && error.message === 'COMANDA_NOT_FOUND') {
      return NextResponse.json({ error: 'Comanda não encontrada ou fechada' }, { status: 404 })
    }
    console.error('[send-prep]', error)
    return NextResponse.json({ error: 'Erro ao enviar para produção' }, { status: 500 })
  }
}
