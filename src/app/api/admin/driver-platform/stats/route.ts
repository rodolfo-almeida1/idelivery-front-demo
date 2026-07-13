import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { subDays, startOfDay, eachDayOfInterval, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export async function GET() {
  await requireRole('SUPER_ADMIN')

  const now = new Date()
  const todayStart = startOfDay(now)
  const last30Start = subDays(todayStart, 30)
  const last7Start = subDays(todayStart, 7)

  const [
    totalPilots,
    approvedPilots,
    pendingPilots,
    onlinePilots,
    totalOffers,
    acceptedOffers,
    pendingOffers,
    expiredOffers,
    tenantsWithPool,
    tenantsWithPoolActive,
    deliveriesToday,
    deliveriesLast7d,
    offersLast30d,
    recentActivity,
  ] = await Promise.all([
    prisma.driverAccount.count(),
    prisma.driverAccount.count({ where: { isPoolApproved: true } }),
    prisma.driverAccount.count({ where: { isPoolApproved: false } }),
    prisma.driverAccount.count({ where: { status: { not: 'offline' } } }),

    prisma.deliveryOffer.count(),
    prisma.deliveryOffer.count({ where: { status: 'accepted' } }),
    prisma.deliveryOffer.count({ where: { status: 'pending', expiresAt: { gt: now } } }),
    prisma.deliveryOffer.count({ where: { OR: [{ status: 'expired' }, { status: 'pending', expiresAt: { lt: now } }] } }),

    prisma.tenant.count({ where: { driverPoolEnabled: true } }),
    prisma.tenant.count({ where: { driverPoolEnabled: true, status: 'ACTIVE' } }),

    prisma.deliveryOffer.count({
      where: { status: 'accepted', acceptedAt: { gte: todayStart } },
    }),
    prisma.deliveryOffer.count({
      where: { status: 'accepted', acceptedAt: { gte: last7Start } },
    }),

    prisma.deliveryOffer.findMany({
      where: { createdAt: { gte: last30Start } },
      select: { createdAt: true, status: true },
      orderBy: { createdAt: 'asc' },
    }),

    prisma.deliveryOffer.findMany({
      where: { createdAt: { gte: last7Start } },
      take: 20,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        acceptedAt: true,
        acceptedBy: { select: { name: true, phone: true } },
        tenant: { select: { name: true, storeCity: true } },
        order: { select: { orderNumber: true, total: true, deliveryAddress: true } },
      },
    }),
  ])

  // Gráfico últimos 30 dias
  const days = eachDayOfInterval({ start: last30Start, end: now })
  const chart = days.map((day) => {
    const label = format(day, 'dd/MM', { locale: ptBR })
    const dayStr = format(day, 'yyyy-MM-dd')
    const dayOffers = offersLast30d.filter((o) => format(o.createdAt, 'yyyy-MM-dd') === dayStr)
    return {
      date: label,
      total: dayOffers.length,
      aceitas: dayOffers.filter((o) => o.status === 'accepted').length,
      expiradas: dayOffers.filter((o) => o.status === 'expired' || (o.status === 'pending' && o.createdAt < now)).length,
    }
  })

  const conversionRate = totalOffers > 0 ? Math.round((acceptedOffers / totalOffers) * 1000) / 10 : 0

  return NextResponse.json({
    pilots: { total: totalPilots, approved: approvedPilots, pending: pendingPilots, online: onlinePilots },
    offers: { total: totalOffers, accepted: acceptedOffers, pending: pendingOffers, expired: expiredOffers, conversionRate },
    cities: { withPool: tenantsWithPool, activeWithPool: tenantsWithPoolActive },
    deliveries: { today: deliveriesToday, last7d: deliveriesLast7d },
    chart,
    recentActivity,
  })
}
