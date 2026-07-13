import { NextRequest, NextResponse } from 'next/server'
import { requireTenantAccess } from '@/lib/auth/require-tenant-access'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { isTenantKitchenPanelEnabled } from '@/lib/tenant/kitchen-panel'
import {
  PRESENCIAL_BAR_ORDER_PREFIX,
  PRESENCIAL_KITCHEN_ORDER_PREFIX,
  PRESENCIAL_PREP_ORDER_PREFIX,
  parsePresencialPrepStation,
} from '@/lib/presencial/presencial-prep-order'
import {
  resolveOrderItemDisplayName,
  stripDisplayMarkerFromNotes,
} from '@/lib/orders/order-item-display-name'
import {
  formatSalaoPlaceLabel,
  resolveKitchenStationTag,
} from '@/lib/presencial/resolve-prep-destination'

export async function GET(request: NextRequest) {
  try {
    const gate = await requireTenantAccess(request, 'kitchen')
    if (!gate.ok) return gate.response
    const { session, access } = gate
    const tenantId = access.tenantId

    // Verifica se o tenant requer cozinha
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessType: true, kitchenEnabled: true },
    })

    if (
      !tenant ||
      !isTenantKitchenPanelEnabled({
        businessType: tenant.businessType,
        kitchenEnabled: tenant.kitchenEnabled,
      })
    ) {
      return NextResponse.json(
        { error: 'Painel de cozinha não está ativo para esta loja' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)
    const filter = searchParams.get('filter') || 'all'
    // station pode ser qualquer slug: "kitchen", "bar", "churrasqueira", etc.
    const station = searchParams.get('station') ?? null

    const where: any = {
      tenantId,
      status: {
        in: [OrderStatus.PREPARING, OrderStatus.READY],
      },
    }

    if (filter === 'preparing') {
      where.status = OrderStatus.PREPARING
    } else if (filter === 'ready') {
      where.status = OrderStatus.READY
    }

    let orders = await prisma.order.findMany({
      where,
      include: {
        user: {
          select: {
            name: true,
            phone: true,
          },
        },
        items: {
          include: {
            variants: true,
            extras: true,
            product: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: [
        { createdAt: 'asc' },
      ],
    })

    if (station) {
      orders = orders.filter((o) => {
        const parsedStation = parsePresencialPrepStation(o.externalOrderId)
        if (parsedStation) return parsedStation === station
        // pedido não-salão (delivery etc.) — só aparece sem filtro de estação
        return false
      })
    }

    const kitchenOrders = orders.map((order) => {
      const payload = order.externalPayload as {
        mesaName?: string | null
        kind?: string
        station?: string
        stationLabel?: string
      } | null
      const isSalaoPrep =
        payload?.kind === 'presencial_prep_batch' ||
        payload?.kind === 'presencial_kitchen_batch' ||
        payload?.kind === 'presencial_bar_batch' ||
        order.externalOrderId?.startsWith(PRESENCIAL_PREP_ORDER_PREFIX) ||
        order.externalOrderId?.startsWith(PRESENCIAL_KITCHEN_ORDER_PREFIX) ||
        order.externalOrderId?.startsWith(PRESENCIAL_BAR_ORDER_PREFIX)
      const stationTag = resolveKitchenStationTag({
        stationLabel: payload?.stationLabel,
        station: payload?.station,
        externalOrderId: order.externalOrderId,
        kind: payload?.kind,
        isSalaoPrep,
      })
      const salaoLabel = isSalaoPrep
        ? `${stationTag ? `${stationTag} · ` : ''}${formatSalaoPlaceLabel({
            mesaName: payload?.mesaName,
          })}`
        : null

      return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.user?.name || order.customerName || 'Cliente não cadastrado',
      customerPhone: order.customerPhone,
      total: order.total,
      status: order.status,
      type: order.type,
      createdAt: order.createdAt.toISOString(),
      salaoLabel,
      priority: null,
      estimatedReadyAt: null,
      items: order.items.map((item) => ({
        name: resolveOrderItemDisplayName(item.product.name, item.notes),
        quantity: item.quantity,
        notes: stripDisplayMarkerFromNotes(item.notes) ?? item.notes,
        variants: item.variants.map((v) => ({ name: v.name, price: v.price })),
        extras: item.extras.map((e) => ({ name: e.name, price: e.price })),
      })),
    }
    })

    return NextResponse.json({ orders: kitchenOrders })
  } catch (error) {
    console.error('Error fetching kitchen orders:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar pedidos da cozinha' },
      { status: 500 }
    )
  }
}

