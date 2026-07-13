import { NextRequest, NextResponse } from 'next/server'
import { OrderStatus } from '@prisma/client'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { driverChangedBy, findOrderForDriverSession } from '@/lib/driver-app/order-access'
import { prisma } from '@/lib/prisma/client'

const EVENT_MAP: Record<string, { title: string; note: string }> = {
  ARRIVED: { title: 'Entregador chegou ao destino', note: 'Chegada confirmada no app do entregador' },
  CUSTOMER_ABSENT: { title: 'Cliente ausente', note: 'Cliente não localizado no endereço' },
  TRAFFIC: { title: 'Atraso por trânsito', note: 'Entregador reportou trânsito intenso' },
  ADDRESS_ISSUE: { title: 'Problema no endereço', note: 'Entregador reportou dificuldade no endereço' },
}

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const eventType = String(body?.eventType || '').toUpperCase()
    const extraNote = String(body?.note || '').trim()
    const mapped = EVENT_MAP[eventType]
    if (!mapped) {
      return NextResponse.json({ error: 'Evento inválido.' }, { status: 400 })
    }

    const order = await findOrderForDriverSession(session, params.orderId)
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
    }

    const note = extraNote ? `${mapped.note}. ${extraNote}` : mapped.note
    const changedBy = driverChangedBy(session)

    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: order.status as OrderStatus,
        changedBy,
        notes: `[DRIVER_EVENT:${eventType}] ${note}`,
      },
    })

    await prisma.notification.create({
      data: {
        type: 'SYSTEM',
        channel: 'IN_APP',
        tenantId: order.tenantId,
        orderId: order.id,
        title: mapped.title,
        message: `Pedido #${order.orderNumber || order.id.slice(0, 8)} - ${note}`,
        data: {
          source: 'driver-app',
          eventType,
          driverId: order.deliveryDriverId,
          customerName: order.customerName || null,
        },
      },
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Erro ao registrar evento de entrega:', error)
    return NextResponse.json({ error: 'Erro ao registrar evento.' }, { status: 500 })
  }
}

