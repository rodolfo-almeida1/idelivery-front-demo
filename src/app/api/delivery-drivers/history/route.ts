import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    // Busca todos os pedidos que têm entregador atribuído
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        deliveryDriverId: {
          not: null,
        },
        status: {
          in: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
        },
      },
      include: {
        deliveryDriver: true,
        user: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    // Formata o histórico
    const historyRaw = await Promise.all(
      orders.map(async (order) => {
        const driver = order.deliveryDriver
        const commissionRate = driver?.commissionRate || 0
        const commission = (order.total * commissionRate) / 100

        // Busca quando foi atribuído
        const assignedHistory = await prisma.orderStatusHistory.findFirst({
          where: {
            orderId: order.id,
            status: 'OUT_FOR_DELIVERY',
          },
          orderBy: {
            createdAt: 'asc',
          },
        })

        // Busca quando foi entregue
        const deliveredHistory = await prisma.orderStatusHistory.findFirst({
          where: {
            orderId: order.id,
            status: 'DELIVERED',
          },
          orderBy: {
            createdAt: 'asc',
          },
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
    const avgDeliveryMinutes = deliveryTimes.length > 0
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
  } catch (error) {
    console.error('Error fetching delivery history:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar histórico de entregas' },
      { status: 500 }
    )
  }
}


