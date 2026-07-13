import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { analyticsRangeUtcFromDays, getBrazilHourOfOrder } from '@/lib/utils/brazil-time'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const searchParams = request.nextUrl.searchParams
    const period = searchParams.get('period') || '30d'

    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    const { start: dateStart, end: dateEnd } = analyticsRangeUtcFromDays(days)

    // Busca pedidos do período
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        createdAt: {
          gte: dateStart,
          lte: dateEnd,
        },
        status: {
          not: OrderStatus.CANCELLED,
        },
      },
      select: {
        createdAt: true,
      },
    })

    // Agrupa por hora
    const hourMap = new Map<number, number>()

    orders.forEach((order) => {
      const hour = getBrazilHourOfOrder(order.createdAt)
      hourMap.set(hour, (hourMap.get(hour) || 0) + 1)
    })

    // Cria array com todas as horas
    const peakHours = Array.from({ length: 24 }, (_, i) => ({
      hora: `${i.toString().padStart(2, '0')}:00`,
      pedidos: hourMap.get(i) || 0,
    }))

    return NextResponse.json({ peakHours })
  } catch (error) {
    console.error('Erro ao buscar horários de pico:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar horários de pico' },
      { status: 500 }
    )
  }
}


