import { NextRequest, NextResponse } from 'next/server'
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
    const etaMinutes = Math.max(1, Math.min(180, Number(body?.etaMinutes || 0)))
    if (!Number.isFinite(etaMinutes)) {
      return NextResponse.json({ error: 'ETA inválido' }, { status: 400 })
    }

    const found = await findOrderForDriverSession(session, params.orderId)
    if (!found) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const order = await prisma.order.findUnique({
      where: { id: found.id },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        status: true,
        tenantId: true,
        deliveryDriverId: true,
      },
    })
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    const changedBy = driverChangedBy(session)

    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: order.status,
        changedBy,
        notes: `[ETA_UPDATE] ${etaMinutes} minutos`,
      },
    })

    await prisma.notification.create({
      data: {
        tenantId: order.tenantId,
        orderId: order.id,
        type: 'SYSTEM',
        channel: 'IN_APP',
        title: 'ETA atualizado pelo entregador',
        message: `Pedido #${order.orderNumber || order.id.slice(0, 8)} com ETA de ${etaMinutes} min.`,
        data: { source: 'driver-app', etaMinutes, driverId: order.deliveryDriverId },
      },
    })

    if (order.customerPhone) {
      const firstName = (order.customerName || 'Cliente').split(' ')[0]
      await sendWhatsAppMessage(
        order.tenantId,
        order.customerPhone,
        `🚚 Oi, ${firstName}! Seu pedido #${order.orderNumber || order.id.slice(0, 8)} está a caminho.\nPrevisão atual de chegada: *${etaMinutes} minutos*.`,
        { bypassBotPause: true, idempotencyKeyBase: `driver-eta:${order.id}:${etaMinutes}` }
      )
    }

    return NextResponse.json({ ok: true, etaMinutes })
  } catch (error) {
    console.error('Erro ao atualizar ETA:', error)
    return NextResponse.json({ error: 'Erro ao atualizar ETA.' }, { status: 500 })
  }
}

