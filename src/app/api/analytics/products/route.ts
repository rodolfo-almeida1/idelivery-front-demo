import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { analyticsRangeUtcFromDays } from '@/lib/utils/brazil-time'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const searchParams = request.nextUrl.searchParams
    const period = searchParams.get('period') || '30d'
    const limit = parseInt(searchParams.get('limit') || '10')

    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
    const { start: dateStart, end: dateEnd } = analyticsRangeUtcFromDays(days)

    // Busca produtos mais vendidos
    const orderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          tenantId,
          createdAt: {
            gte: dateStart,
            lte: dateEnd,
          },
          status: {
            not: OrderStatus.CANCELLED,
          },
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            price: true,
            image: true,
          },
        },
        order: {
          select: {
            total: true,
            createdAt: true,
            items: {
              select: {
                quantity: true,
              },
            },
          },
        },
      },
    })

    // Agrupa por produto
    const productMap = new Map<
      string,
      {
        id: string
        name: string
        price: number
        image: string | null
        quantity: number
        revenue: number
        orders: number
      }
    >()

    orderItems.forEach(item => {
      const existing = productMap.get(item.productId) || {
        id: item.productId,
        name: item.product.name,
        price: item.product.price,
        image: item.product.image,
        quantity: 0,
        revenue: 0,
        orders: 0,
      }

      // Usa o totalPrice do item que já inclui variantes e extras
      const itemRevenue = item.totalPrice

      productMap.set(item.productId, {
        ...existing,
        quantity: existing.quantity + item.quantity,
        revenue: existing.revenue + itemRevenue,
        orders: existing.orders + 1,
      })
    })

    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, limit)

    return NextResponse.json({ products: topProducts })
  } catch (error) {
    console.error('Erro ao buscar produtos mais vendidos:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar produtos mais vendidos' },
      { status: 500 }
    )
  }
}

