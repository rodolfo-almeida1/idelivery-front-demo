import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { formatInTimeZone } from 'date-fns-tz'
import { APP_TIME_ZONE, brazilCalendarStartUtc } from '@/lib/utils/brazil-time'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const now = new Date()
    const todayStart = brazilCalendarStartUtc(0, now)
    const yesterdayStart = brazilCalendarStartUtc(1, now)
    const weekRangeStart = brazilCalendarStartUtc(6, now)

    const [
      ordersToday,
      revenueResult,
      pendingOrders,
      activeProducts,
      ordersYesterday,
      revenueYesterdayAgg,
      weekOrders,
    ] = await Promise.all([
      prisma.order.count({
        where: {
          tenantId: auth.tenantId,
          createdAt: { gte: todayStart, lte: now },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
      }),
      prisma.order.aggregate({
        where: {
          tenantId: auth.tenantId,
          createdAt: { gte: todayStart, lte: now },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
        _sum: { total: true },
      }),
      prisma.order.count({
        where: {
          tenantId: auth.tenantId,
          status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PREPARING] },
        },
      }),
      prisma.product.count({
        where: { tenantId: auth.tenantId, isActive: true },
      }),
      prisma.order.count({
        where: {
          tenantId: auth.tenantId,
          createdAt: { gte: yesterdayStart, lt: todayStart },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
      }),
      prisma.order.aggregate({
        where: {
          tenantId: auth.tenantId,
          createdAt: { gte: yesterdayStart, lt: todayStart },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
        _sum: { total: true },
      }),
      prisma.order.findMany({
        where: {
          tenantId: auth.tenantId,
          createdAt: { gte: weekRangeStart, lte: now },
          status: { notIn: [OrderStatus.CANCELLED] },
        },
        select: { createdAt: true, total: true },
        take: 10000,
      }),
    ])

    const revenueToday = Number(revenueResult._sum.total ?? 0)
    const avgTicket = ordersToday > 0 ? revenueToday / ordersToday : 0
    const revenueYesterday = Number(revenueYesterdayAgg._sum.total ?? 0)

    const last7Days: { label: string; orders: number; revenue: number }[] = []
    for (let i = 6; i >= 0; i--) {
      const dayStart = brazilCalendarStartUtc(i, now)
      const dayEnd = i === 0 ? now : brazilCalendarStartUtc(i - 1, now)
      const label = formatInTimeZone(dayStart, APP_TIME_ZONE, 'dd/MM')
      const inDay = weekOrders.filter((o) => o.createdAt >= dayStart && o.createdAt < dayEnd)
      last7Days.push({
        label,
        orders: inDay.length,
        revenue: inDay.reduce((s, o) => s + Number(o.total ?? 0), 0),
      })
    }

    return NextResponse.json({
      ordersToday,
      revenueToday,
      pendingOrders,
      avgTicket,
      activeProducts,
      ordersYesterday,
      revenueYesterday,
      last7Days,
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/dashboard]', e)
    return NextResponse.json({ error: 'Erro ao carregar dashboard' }, { status: 500 })
  }
}
