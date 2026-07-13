import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { canChangeStatus } from '@/lib/workflows/order-status-flow'

/** Confirma pedidos PENDING quando autoConfirmOrders está ativo (Assistente). */
export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { autoConfirmOrders: true, businessType: true },
    })
    if (!tenant?.autoConfirmOrders) {
      return NextResponse.json({ accepted: [] })
    }

    const pending = await prisma.order.findMany({
      where: { tenantId: auth.tenantId, status: OrderStatus.PENDING },
      select: { id: true, orderNumber: true, status: true },
      orderBy: { createdAt: 'asc' },
      take: 20,
    })

    const accepted: string[] = []
    for (const order of pending) {
      if (!canChangeStatus(order.status, OrderStatus.CONFIRMED, tenant.businessType)) continue
      await prisma.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.CONFIRMED },
      })
      await prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.CONFIRMED,
          notes: 'Aceito automaticamente (Assistente iDelivery)',
        },
      })
      accepted.push(order.orderNumber)
    }

    return NextResponse.json({ accepted, serverTime: new Date().toISOString() })
  } catch (e) {
    console.error('[POST /api/print-assistant/accept-pending]', e)
    return NextResponse.json({ error: 'Erro ao aceitar pedidos' }, { status: 500 })
  }
}
