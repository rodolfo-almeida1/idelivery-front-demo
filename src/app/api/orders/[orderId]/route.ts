import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus, OrderType, OrderSource } from '@prisma/client'
import { parseIfoodOrderDisplayFromExternalPayload } from '@/lib/ifood/ifood-order-display'
import { canChangeStatus } from '@/lib/workflows/order-status-flow'
import { isPartyScheduledAdvanceTransition } from '@/lib/salgateria/party-scheduled-order'
import { enqueueWhatsappOrderStatusNotification } from '@/lib/outbound/enqueue-outbound-whatsapp'
import { analyzeTenantBehavior } from '@/lib/whatsapp/ai/tenantMemory'
import {
  tryMercadoPagoRefundWhenOrderCancelled,
  type MercadoPagoRefundApiResult,
} from '@/lib/payments/mercado-pago-refund'
import { notifyIfoodPartnerOrderStatusAfterUpdate } from '@/lib/ifood/outbound-status-sync'
import { syncIfoodOrderStatusFromPanel } from '@/lib/ifood/sync-status-from-panel'
import { notifyQueroDeliveryPartnerOrderStatusAfterUpdate } from '@/lib/quero-delivery/outbound-status-sync'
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
  user: { select: { name: true, phone: true, email: true } },
  tenant: { select: { businessType: true } },
  deliveryDriver: { select: { id: true, name: true } },
} as const

function pickupOrBalcaoSkipOutForDelivery(
  order: { type: OrderType },
  from: OrderStatus,
  to: OrderStatus
) {
  return (
    (order.type === OrderType.PICKUP || order.type === OrderType.DINE_IN) &&
    from === OrderStatus.READY &&
    to === OrderStatus.DELIVERED
  )
}

export async function GET(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId },
      include: orderDetailInclude,
    })

    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const ifoodDisplay =
      order.orderSource === OrderSource.IFOOD
        ? parseIfoodOrderDisplayFromExternalPayload(order.externalPayload)
        : null

    return NextResponse.json({ order, ifoodDisplay })
  } catch (e) {
    console.error('[GET /api/orders/[orderId]]', e)
    return NextResponse.json({ error: 'Erro ao carregar pedido' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId },
      include: { tenant: { select: { businessType: true } } },
    })

    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const hasPayment = body.paymentStatus !== undefined && body.paymentStatus !== null
    const hasStatus = body.status !== undefined && body.status !== null

    if (hasPayment && hasStatus) {
      return NextResponse.json(
        { error: 'Envie apenas uma alteração por requisição (pagamento ou status)' },
        { status: 400 }
      )
    }

    if (hasPayment) {
      const ps = String(body.paymentStatus)
      if (ps !== 'paid') {
        return NextResponse.json({ error: 'Atualização de pagamento não suportada' }, { status: 400 })
      }
      if (order.paymentMethod !== 'PIX' || order.paymentStatus !== 'pending') {
        return NextResponse.json({ error: 'Não é possível confirmar este pagamento' }, { status: 400 })
      }
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'paid' },
      })
      const updatedAfterPayment = await prisma.order.findFirst({
        where: { id: params.orderId, tenantId },
        include: orderDetailInclude,
      })
      return NextResponse.json({ order: updatedAfterPayment })
    } else if (hasStatus) {
      const newStatus = body.status as OrderStatus
      const businessType = order.tenant.businessType
      const previousStatus = order.status

      let allowed = canChangeStatus(order.status, newStatus, businessType)
      if (!allowed && pickupOrBalcaoSkipOutForDelivery(order, order.status, newStatus)) {
        allowed = true
      }
      if (!allowed && isPartyScheduledAdvanceTransition(order, newStatus)) {
        allowed = true
      }
      if (!allowed) {
        return NextResponse.json({ error: 'Transição de status inválida' }, { status: 400 })
      }

      const data: {
        status: OrderStatus
        deliveredAt?: Date
        cancelledAt?: Date
      } = { status: newStatus }

      if (newStatus === OrderStatus.DELIVERED) {
        data.deliveredAt = new Date()
      } else if (newStatus === OrderStatus.CANCELLED) {
        data.cancelledAt = new Date()
      }

      await prisma.$transaction(async (tx) => {
        await tx.order.update({
          where: { id: order.id },
          data,
        })
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status: newStatus,
            changedBy: (session.user as { id?: string }).id || 'unknown',
            notes: typeof body.notes === 'string' ? body.notes : null,
          },
        })
        if (newStatus === OrderStatus.CANCELLED && previousStatus !== OrderStatus.CANCELLED) {
          await restoreStockForOrder(tx, { tenantId, orderId: order.id })
        }
      })

      // Aprendizado comportamental: disparar análise assíncrona ao confirmar/entregar
      if (
        newStatus === OrderStatus.CONFIRMED ||
        newStatus === OrderStatus.DELIVERED ||
        newStatus === OrderStatus.PREPARING
      ) {
        void analyzeTenantBehavior(tenantId).catch(() => {})
      }

      // Regra de notificações: 3 mensagens por pedido.
      // Entrega: recebido → em produção (PREPARING) → saiu para entrega (OUT_FOR_DELIVERY)
      // Retirada: recebido → em produção (PREPARING) → pronto/aguardando retirada (READY)
      const shouldNotify =
        order.status !== newStatus &&
        (newStatus === OrderStatus.PREPARING ||
          newStatus === OrderStatus.READY ||
          newStatus === OrderStatus.OUT_FOR_DELIVERY ||
          newStatus === OrderStatus.CANCELLED)

      if (shouldNotify) {
        try {
          const full = await prisma.order.findUnique({
            where: { id: order.id },
            select: { id: true, orderSource: true },
          })
          if (
            full &&
            full.orderSource !== OrderSource.IFOOD &&
            full.orderSource !== OrderSource.QUERO_DELIVERY
          ) {
            await enqueueWhatsappOrderStatusNotification({
              tenantId,
              orderId: full.id,
              status: newStatus,
            })
          }
        } catch (e) {
          console.error('[PATCH /api/orders/[orderId]] fila WhatsApp', e)
        }
      }

      let ifoodCancellation:
        | { ok: boolean; message?: string }
        | undefined

      if (previousStatus !== newStatus && newStatus === OrderStatus.DELIVERED) {
        void runOrderDeliveredSideEffects(order.id).catch((err) =>
          console.warn('[PATCH /api/orders/[orderId]] delivered side effects:', err)
        )
      }
      if (previousStatus !== newStatus && newStatus === OrderStatus.CANCELLED) {
        void runOrderCancelledLoyaltyReversal(order.id)
      }

      if (previousStatus !== newStatus) {
        if (newStatus === OrderStatus.CANCELLED && order.orderSource === OrderSource.IFOOD) {
          try {
            const sync = await syncIfoodOrderStatusFromPanel({
              orderId: order.id,
              tenantId,
              previousStatus,
              newStatus,
              ifoodCancellationCode:
                typeof body.ifoodCancellationCode === 'string'
                  ? body.ifoodCancellationCode.trim()
                  : undefined,
            })
            if (sync.attempted) {
              ifoodCancellation = sync.warnings.length
                ? { ok: false, message: sync.warnings.join('; ') }
                : {
                    ok: true,
                    message:
                      'Cancelamento enviado ao iFood. O portal pode levar alguns segundos para refletir.',
                  }
            }
          } catch (err) {
            console.warn('[PATCH orders] ifood cancel sync', err)
            ifoodCancellation = {
              ok: false,
              message: 'Erro ao comunicar cancelamento ao iFood',
            }
          }
        } else {
          void notifyIfoodPartnerOrderStatusAfterUpdate({
            orderId: order.id,
            tenantId,
            previousStatus,
            newStatus,
          }).catch((err) => console.warn('[PATCH orders] ifood outbound status', err))
        }
        void notifyQueroDeliveryPartnerOrderStatusAfterUpdate({
          orderId: order.id,
          tenantId,
          previousStatus,
          newStatus,
        }).catch((err) => console.warn('[PATCH orders] quero-delivery outbound status', err))
      }

      let mercadoPagoRefund: MercadoPagoRefundApiResult | undefined
      if (
        newStatus === OrderStatus.CANCELLED &&
        previousStatus !== OrderStatus.CANCELLED &&
        order.orderSource !== OrderSource.IFOOD &&
        order.orderSource !== OrderSource.QUERO_DELIVERY
      ) {
        try {
          mercadoPagoRefund = await tryMercadoPagoRefundWhenOrderCancelled(order.id)
        } catch (e) {
          console.warn('[PATCH /api/orders/[orderId]] estorno MP', e)
          mercadoPagoRefund = {
            attempted: true,
            ok: false,
            error: e instanceof Error ? e.message : 'Erro ao solicitar estorno',
          }
        }
      }

      const updated = await prisma.order.findFirst({
        where: { id: params.orderId, tenantId },
        include: orderDetailInclude,
      })

      return NextResponse.json({
        order: updated,
        ...(mercadoPagoRefund ? { mercadoPagoRefund } : {}),
        ...(ifoodCancellation ? { ifoodCancellation } : {}),
      })
    } else {
      return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })
    }
  } catch (e) {
    console.error('[PATCH /api/orders/[orderId]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar pedido' }, { status: 500 })
  }
}
