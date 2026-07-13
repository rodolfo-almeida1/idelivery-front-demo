import { NextRequest, NextResponse } from 'next/server'
import { requireTenantAccess } from '@/lib/auth/require-tenant-access'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import {
  isPresencialPrepOrder,
  parsePresencialKitchenComandaId,
  parsePresencialPrepStation,
  syncComandaItemsKitchenStatus,
} from '@/lib/presencial/presencial-kitchen-order'
import {
  formatSalaoPlaceLabel,
  prepStationSlugLabel,
} from '@/lib/presencial/resolve-prep-destination'
import { recordTenantPanelAttentionSignal } from '@/lib/tenant/panel-attention-signal'
import { notifyWaitersComandaItemsReady } from '@/lib/waiter-app/notify-waiter-push'

export async function PUT(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const gate = await requireTenantAccess(request, 'kitchen')
    if (!gate.ok) return gate.response
    const { session, access } = gate
    const tenantId = access.tenantId

    // Verifica se o pedido existe e pertence ao tenant
    const order = await prisma.order.findFirst({
      where: {
        id: params.orderId,
        tenantId,
        status: OrderStatus.PREPARING,
      },
      select: {
        id: true,
        externalOrderId: true,
        externalPayload: true,
      },
    })

    if (!order) {
      return NextResponse.json(
        { error: 'Pedido não encontrado ou não está em preparo' },
        { status: 404 }
      )
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: params.orderId },
        data: { status: OrderStatus.READY },
      })

      if (isPresencialPrepOrder(order.externalOrderId)) {
        const payload = order.externalPayload as { comandaItemIds?: string[] } | null
        const itemIds = Array.isArray(payload?.comandaItemIds) ? payload.comandaItemIds : []
        await syncComandaItemsKitchenStatus(tx, itemIds, 'READY')
      }

      return updated
    })

    await prisma.orderStatusHistory.create({
      data: {
        orderId: params.orderId,
        status: OrderStatus.READY,
        changedBy: session.user.id || 'system',
        notes: 'Pedido marcado como pronto na cozinha',
      },
    })

    if (isPresencialPrepOrder(order.externalOrderId)) {
      const comandaId = parsePresencialKitchenComandaId(order.externalOrderId!)
      if (comandaId) {
        const comanda = await prisma.comanda.findFirst({
          where: { id: comandaId, tenantId },
          select: {
            mesa: { select: { name: true } },
            label: true,
          },
        })
        const payload = order.externalPayload as {
          station?: string
          stationLabel?: string
        } | null
        const stationSlug =
          payload?.station?.trim() ||
          parsePresencialPrepStation(order.externalOrderId) ||
          'kitchen'
        const stationLabel =
          payload?.stationLabel?.trim() || prepStationSlugLabel(stationSlug)
        const mesaLabel = formatSalaoPlaceLabel({
          mesaName: comanda?.mesa?.name,
          balcaoLabel: comanda?.label,
        })
        void recordTenantPanelAttentionSignal({
          tenantId,
          kind: 'salao_kitchen_ready',
          summary: `${mesaLabel} — itens prontos na ${stationLabel}`,
        })
        void notifyWaitersComandaItemsReady({
          tenantId,
          comandaId,
          mesaName: comanda?.mesa?.name ?? null,
          label: comanda?.label ?? null,
          stationLabel,
        })
      }
    }

    return NextResponse.json({ order: updatedOrder })
  } catch (error: any) {
    console.error('Error marking order as ready:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao marcar pedido como pronto' },
      { status: 500 }
    )
  }
}


