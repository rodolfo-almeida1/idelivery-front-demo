import { NextRequest, NextResponse } from 'next/server'
import { OrderStatus } from '@prisma/client'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { findOrderForDriverSession } from '@/lib/driver-app/order-access'
import { prisma } from '@/lib/prisma/client'
import { runOrderDeliveredSideEffects } from '@/lib/orders/order-delivered-side-effects'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const order = await findOrderForDriverSession(session, params.orderId)
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    if (order.status !== OrderStatus.OUT_FOR_DELIVERY) {
      return NextResponse.json(
        { error: 'Somente pedidos em rota podem ser confirmados.' },
        { status: 400 }
      )
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.DELIVERED, deliveredAt: new Date() },
      select: { id: true, status: true, tenantId: true },
    })

    const changedBy =
      session.mode === 'pool' ? session.driverAccountId : session.driverId

    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: OrderStatus.DELIVERED,
        changedBy,
        notes: 'Entrega confirmada no app nativo do entregador',
      },
    })

    void runOrderDeliveredSideEffects(order.id).catch((err) =>
      console.warn('[driver-app confirm] delivered side effects:', err)
    )

    if (order.deliveryDriverId) {
      const remaining = await prisma.order.count({
        where: {
          deliveryDriverId: order.deliveryDriverId,
          status: OrderStatus.OUT_FOR_DELIVERY,
        },
      })
      if (remaining === 0) {
        await prisma.deliveryDriver.update({
          where: { id: order.deliveryDriverId },
          data: { status: 'available' },
        })
      }
    }

    return NextResponse.json({ order: updated })
  } catch (error: unknown) {
    console.error('Erro ao confirmar entrega (driver-app):', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao confirmar entrega' },
      { status: 500 }
    )
  }
}
