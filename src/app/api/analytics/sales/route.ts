import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { subDays } from 'date-fns'
import { OrderStatus } from '@prisma/client'
import {
  analyticsRangeUtcFromDays,
  analyticsRangeUtcFromParams,
} from '@/lib/utils/brazil-time'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const searchParams = request.nextUrl.searchParams
    const period = searchParams.get('period') || '30d'
    const startDateParam = searchParams.get('startDate')
    const endDateParam = searchParams.get('endDate')

    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    let dateStart: Date
    let dateEnd: Date
    if (startDateParam && endDateParam) {
      const r = analyticsRangeUtcFromParams(new Date(startDateParam), new Date(endDateParam))
      dateStart = r.start
      dateEnd = r.end
    } else if (startDateParam || endDateParam) {
      const end = endDateParam ? new Date(endDateParam) : new Date()
      const start = startDateParam ? new Date(startDateParam) : subDays(end, days)
      const r = analyticsRangeUtcFromParams(start, end)
      dateStart = r.start
      dateEnd = r.end
    } else {
      const r = analyticsRangeUtcFromDays(days)
      dateStart = r.start
      dateEnd = r.end
    }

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
      include: {
        items: {
          include: {
            product: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json({ orders })
  } catch (error) {
    console.error('Erro ao buscar dados de vendas:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar dados de vendas' },
      { status: 500 }
    )
  }
}


