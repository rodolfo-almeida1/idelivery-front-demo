import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const orders = await prisma.order.findMany({
      where: {
        tenantId: auth.tenantId,
        deliveryDriverId: { not: null },
        status: { in: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] },
      },
      include: {
        deliveryDriver: true,
        user: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const historyRaw = await Promise.all(
      orders.map(async (order) => {
        const driver = order.deliveryDriver
        const commissionRate = driver?.commissionRate || 0
        const commission = (order.total * commissionRate) / 100

        const assignedHistory = await prisma.orderStatusHistory.findFirst({
          where: { orderId: order.id, status: 'OUT_FOR_DELIVERY' },
          orderBy: { createdAt: 'asc' },
        })

        const deliveredHistory = await prisma.orderStatusHistory.findFirst({
          where: { orderId: order.id, status: 'DELIVERED' },
          orderBy: { createdAt: 'asc' },
        })

        return {
          id: order.id,
          orderNumber: order.orderNumber,
          driverName: driver?.name || 'N/A',
          customerName: order.user?.name || order.customerName || 'Cliente não cadastrado',
          deliveryAddress: order.deliveryAddress || 'N/A',
          total: order.total,
          commission,
          status: order.status,
          assignedAt: assignedHistory?.createdAt.toISOString() || order.createdAt.toISOString(),
          deliveredAt: deliveredHistory?.createdAt.toISOString() || null,
        }
      })
    )

    const history = historyRaw
    const delivered = history.filter((h) => h.status === 'DELIVERED' && h.deliveredAt)
    const deliveryTimes = delivered
      .map((h) => {
        const assigned = new Date(h.assignedAt).getTime()
        const deliveredTime = new Date(h.deliveredAt!).getTime()
        return (deliveredTime - assigned) / 60000
      })
      .filter((t) => t > 0 && t < 480)
    const avgDeliveryMinutes =
      deliveryTimes.length > 0
        ? Math.round(deliveryTimes.reduce((a, b) => a + b, 0) / deliveryTimes.length)
        : null

    const byDriver: Record<string, { deliveries: number; commission: number }> = {}
    for (const h of history) {
      const name = h.driverName || 'Sem entregador'
      if (!byDriver[name]) byDriver[name] = { deliveries: 0, commission: 0 }
      if (h.status === 'DELIVERED') {
        byDriver[name].deliveries += 1
        byDriver[name].commission += h.commission
      }
    }

    return NextResponse.json({
      history,
      stats: {
        avgDeliveryMinutes,
        byDriver: Object.entries(byDriver).map(([name, data]) => ({ name, ...data })),
      },
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/delivery-drivers/history]', e)
    return NextResponse.json({ error: 'Erro ao buscar histórico de entregas' }, { status: 500 })
  }
}
