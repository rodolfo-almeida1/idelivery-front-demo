import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { resolveDriverContext } from '@/lib/driver-app/session'
import { prisma } from '@/lib/prisma/client'
import { startOfDay, subDays, startOfWeek, startOfMonth } from 'date-fns'

/** Resumo de ganhos do piloto: hoje / semana / mês */
export async function GET(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const ctx = await resolveDriverContext(session)
    if (!ctx) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const now = new Date()
    const todayStart = startOfDay(now)
    const weekStart = startOfWeek(now, { weekStartsOn: 1 })
    const monthStart = startOfMonth(now)

    let deliveredOrders: { deliveryFee: number; deliveredAt: Date | null; createdAt: Date }[] = []

    if (ctx.mode === 'pool') {
      const offerIds = await prisma.deliveryOffer.findMany({
        where: { acceptedByAccountId: ctx.driverAccountId, status: 'accepted' },
        select: { orderId: true },
      })
      deliveredOrders = await prisma.order.findMany({
        where: {
          id: { in: offerIds.map((o) => o.orderId) },
          status: 'DELIVERED',
        },
        select: { deliveryFee: true, deliveredAt: true, createdAt: true },
      })
    } else {
      deliveredOrders = await prisma.order.findMany({
        where: {
          deliveryDriverId: ctx.driverId,
          tenantId: ctx.tenantId,
          status: 'DELIVERED',
        },
        select: { deliveryFee: true, deliveredAt: true, createdAt: true },
      })
    }

    const sum = (orders: typeof deliveredOrders) =>
      orders.reduce((acc, o) => acc + (o.deliveryFee ?? 0), 0)

    const filter = (start: Date) =>
      deliveredOrders.filter((o) => {
        const d = o.deliveredAt ?? o.createdAt
        return d >= start
      })

    const todayOrders = filter(todayStart)
    const weekOrders = filter(weekStart)
    const monthOrders = filter(monthStart)

    // Últimas 7 dias dia a dia
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const day = startOfDay(subDays(now, 6 - i))
      const nextDay = startOfDay(subDays(now, 5 - i))
      const dayOrders = deliveredOrders.filter((o) => {
        const d = o.deliveredAt ?? o.createdAt
        return d >= day && d < nextDay
      })
      return {
        label: day.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }),
        count: dayOrders.length,
        fees: Math.round(sum(dayOrders) * 100) / 100,
      }
    })

    return NextResponse.json({
      today: { count: todayOrders.length, fees: Math.round(sum(todayOrders) * 100) / 100 },
      week: { count: weekOrders.length, fees: Math.round(sum(weekOrders) * 100) / 100 },
      month: { count: monthOrders.length, fees: Math.round(sum(monthOrders) * 100) / 100 },
      total: { count: deliveredOrders.length, fees: Math.round(sum(deliveredOrders) * 100) / 100 },
      last7,
    })
  } catch (e) {
    console.error('earnings error', e)
    return NextResponse.json({ error: 'Erro ao buscar ganhos' }, { status: 500 })
  }
}
