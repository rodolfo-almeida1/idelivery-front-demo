import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { OrderSource, OrderStatus } from '@prisma/client'
import { canChangeStatus } from '@/lib/workflows/order-status-flow'
import { enqueueWhatsappOrderStatusNotification } from '@/lib/outbound/enqueue-outbound-whatsapp'
import { analyzeTenantBehavior } from '@/lib/whatsapp/ai/tenantMemory'
import {
  tryMercadoPagoRefundWhenOrderCancelled,
  type MercadoPagoRefundApiResult,
} from '@/lib/payments/mercado-pago-refund'
import {
  runOrderCancelledLoyaltyReversal,
  runOrderDeliveredSideEffects,
} from '@/lib/orders/order-delivered-side-effects'
import { restoreStockForOrder } from '@/lib/inventory/stock-service'
const orderDetailInclude = {
  items: {
    include: {
      product: { select: { id: true, name: true } },
      variants: { select: { name: true, price: true } },
      extras: { select: { name: true, price: true } },
    },
  },
  user: { select: { name: true, phone: true } },
  deliveryDriver: { select: { id: true, name: true } },
  deliveryZone: { select: { name: true, estimatedTime: true } },
} as const

export async function GET(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId: auth.tenantId },
      include: orderDetailInclude,
    })

    if (!order) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })

    return NextResponse.json({ order })
  } catch (e) {
    console.error('[GET /api/tenant-app/orders/[orderId]]', e)
    return NextResponse.json({ error: 'Erro ao carregar pedido' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      status?: string
      driverId?: string | null
      confirmPayment?: boolean
    }
    if (!body.status && body.driverId === undefined && !body.confirmPayment) {
      return NextResponse.json({ error: 'Nada a atualizar' }, { status: 400 })
    }

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId: auth.tenantId },
      include: { tenant: { select: { businessType: true } } },
    })
    if (!order) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })

    // Confirmar pagamento PIX
    if (body.confirmPayment) {
      const confirmed = await prisma.order.update({
        where: { id: params.orderId },
        data: { paymentStatus: 'paid' },
      })
      return NextResponse.json({ order: confirmed })
    }

    // Atribuir entregador
    if (body.driverId !== undefined && !body.status) {
      if (body.driverId) {
        const driver = await prisma.deliveryDriver.findFirst({ where: { id: body.driverId, tenantId: auth.tenantId } })
        if (!driver) return NextResponse.json({ error: 'Entregador não encontrado' }, { status: 404 })
      }
      const updated = await prisma.order.update({
        where: { id: params.orderId },
        data: { deliveryDriverId: body.driverId ?? null },
      })
      return NextResponse.json({ order: updated })
    }

    if (!body.status) return NextResponse.json({ error: 'Status obrigatório' }, { status: 400 })

    const newStatus = body.status as OrderStatus
    if (!canChangeStatus(order.status, newStatus, order.tenant.businessType)) {
      return NextResponse.json(
        { error: `Não é possível mudar de ${order.status} para ${newStatus}` },
        { status: 422 }
      )
    }

    const previousStatusForRefund = order.status

    const extraData: { deliveredAt?: Date; cancelledAt?: Date; deliveryDriverId?: string | null } = {}
    if (newStatus === OrderStatus.DELIVERED) extraData.deliveredAt = new Date()
    if (newStatus === OrderStatus.CANCELLED) extraData.cancelledAt = new Date()
    if (body.driverId !== undefined) extraData.deliveryDriverId = body.driverId ?? null

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.order.update({
        where: { id: params.orderId },
        data: { status: newStatus, ...extraData },
      })
      if (newStatus === OrderStatus.CANCELLED && previousStatusForRefund !== OrderStatus.CANCELLED) {
        await restoreStockForOrder(tx, { tenantId: auth.tenantId, orderId: params.orderId })
      }
      return row
    })

    // Regra de notificações: 3 mensagens por pedido.
    // Aprendizado comportamental: disparar análise assíncrona ao confirmar/entregar
    if (
      newStatus === OrderStatus.CONFIRMED ||
      newStatus === OrderStatus.DELIVERED ||
      newStatus === OrderStatus.PREPARING
    ) {
      void analyzeTenantBehavior(auth.tenantId).catch(() => {})
    }

    // Entrega: recebido → em produção (PREPARING) → saiu para entrega (OUT_FOR_DELIVERY)
    // Retirada: recebido → em produção (PREPARING) → pronto/aguardando retirada (READY)
    const shouldNotify =
      order.status !== newStatus &&
      (newStatus === OrderStatus.PREPARING ||
        newStatus === OrderStatus.READY ||
        newStatus === OrderStatus.OUT_FOR_DELIVERY ||
        newStatus === OrderStatus.CANCELLED)

    if (order.status !== newStatus && newStatus === OrderStatus.DELIVERED) {
      void runOrderDeliveredSideEffects(params.orderId).catch((err) =>
        console.warn('[PATCH /api/tenant-app/orders/[orderId]] delivered side effects:', err)
      )
    }
    if (order.status !== newStatus && newStatus === OrderStatus.CANCELLED) {
      void runOrderCancelledLoyaltyReversal(params.orderId)
    }

    if (shouldNotify) {
      try {
        const full = await prisma.order.findUnique({
          where: { id: params.orderId },
          select: { id: true, orderSource: true },
        })
        if (
          full &&
          full.orderSource !== OrderSource.IFOOD &&
          full.orderSource !== OrderSource.QUERO_DELIVERY
        ) {
          await enqueueWhatsappOrderStatusNotification({
            tenantId: auth.tenantId,
            orderId: full.id,
            status: newStatus,
          })
        }
      } catch (e) {
        console.warn('[PATCH /api/tenant-app/orders/[orderId]] fila WhatsApp', e)
      }
    }

    let mercadoPagoRefund: MercadoPagoRefundApiResult | undefined
    if (
      newStatus === OrderStatus.CANCELLED &&
      previousStatusForRefund !== OrderStatus.CANCELLED
    ) {
      try {
        mercadoPagoRefund = await tryMercadoPagoRefundWhenOrderCancelled(params.orderId)
      } catch (e) {
        console.warn('[PATCH /api/tenant-app/orders/[orderId]] estorno MP', e)
        mercadoPagoRefund = {
          attempted: true,
          ok: false,
          error: e instanceof Error ? e.message : 'Erro ao solicitar estorno',
        }
      }
    }

    return NextResponse.json({
      order: updated,
      ...(mercadoPagoRefund ? { mercadoPagoRefund } : {}),
    })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/orders/[orderId]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar pedido' }, { status: 500 })
  }
}
