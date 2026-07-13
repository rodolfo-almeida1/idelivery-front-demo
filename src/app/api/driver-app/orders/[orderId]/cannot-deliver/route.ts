import { NextRequest, NextResponse } from 'next/server'
import { OrderStatus } from '@prisma/client'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { driverChangedBy, findOrderForDriverSession } from '@/lib/driver-app/order-access'
import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const reason = String(body?.reason || 'Cliente ausente').trim()

    const found = await findOrderForDriverSession(session, params.orderId)
    if (!found || found.status !== OrderStatus.OUT_FOR_DELIVERY) {
      return NextResponse.json({ error: 'Pedido não encontrado em rota.' }, { status: 404 })
    }

    const order = await prisma.order.findUnique({
      where: { id: found.id },
      select: {
        id: true,
        orderNumber: true,
        tenantId: true,
        customerPhone: true,
        customerName: true,
        deliveryDriverId: true,
      },
    })
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado em rota.' }, { status: 404 })
    }

    const changedBy = driverChangedBy(session)

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.READY,
        deliveryDriverId: null,
      },
    })

    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: OrderStatus.READY,
        changedBy,
        notes: `[CANNOT_DELIVER] ${reason}`,
      },
    })

    await prisma.notification.create({
      data: {
        tenantId: order.tenantId,
        orderId: order.id,
        type: 'SYSTEM',
        channel: 'IN_APP',
        title: 'Entregador não conseguiu concluir entrega',
        message: `Pedido #${order.orderNumber || order.id.slice(0, 8)} retornou para a loja. Motivo: ${reason}`,
        data: { source: 'driver-app', reason, driverId: order.deliveryDriverId },
      },
    })

    if (order.customerPhone) {
      await sendWhatsAppMessage(
        order.tenantId,
        order.customerPhone,
        `⚠️ Pedido #${order.orderNumber || order.id.slice(0, 8)}: o entregador não conseguiu concluir a entrega neste momento.\nMotivo: ${reason}\nA loja já foi avisada e seguirá com o atendimento.`,
        { bypassBotPause: true, idempotencyKeyBase: `cannot-deliver:${order.id}:${Date.now()}` }
      )
    }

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

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Erro ao marcar não consegui entregar:', error)
    return NextResponse.json({ error: 'Erro ao registrar retorno da entrega.' }, { status: 500 })
  }
}

