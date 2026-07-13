import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { subDays, startOfDay, eachDayOfInterval, eachWeekOfInterval, format, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export async function GET(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const { searchParams } = new URL(request.url)
  const range = searchParams.get('range') || '30' // 7 | 30 | 90
  const days = Math.min(90, Math.max(7, Number(range)))

  const now = new Date()
  const from = startOfDay(subDays(now, days))

  const offers = await prisma.deliveryOffer.findMany({
    where: { createdAt: { gte: from } },
    select: {
      id: true,
      status: true,
      createdAt: true,
      acceptedAt: true,
      order: { select: { total: true, deliveryFee: true } },
      acceptedBy: { select: { id: true, name: true } },
      tenant: { select: { id: true, name: true, storeCity: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  const groupedByDay = eachDayOfInterval({ start: from, end: now }).map((day) => {
    const label = format(day, 'dd/MM', { locale: ptBR })
    const dayKey = format(day, 'yyyy-MM-dd')
    const dayOffers = offers.filter((o) => format(o.createdAt, 'yyyy-MM-dd') === dayKey)
    const accepted = dayOffers.filter((o) => o.status === 'accepted')
    return {
      date: label,
      total: dayOffers.length,
      aceitas: accepted.length,
      taxas: accepted.reduce((s, o) => s + (o.order.deliveryFee ?? 0), 0),
      canceladas: dayOffers.length - accepted.length,
    }
  })

  // Top pilotos
  const pilotMap = new Map<string, { name: string; count: number; fees: number }>()
  for (const o of offers.filter((x) => x.status === 'accepted' && x.acceptedBy)) {
    const k = o.acceptedBy!.id
    const curr = pilotMap.get(k) ?? { name: o.acceptedBy!.name, count: 0, fees: 0 }
    curr.count++
    curr.fees += o.order.deliveryFee ?? 0
    pilotMap.set(k, curr)
  }
  const topPilots = [...pilotMap.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  // Top cidades
  const cityMap = new Map<string, { city: string; count: number }>()
  for (const o of offers.filter((x) => x.status === 'accepted' && x.tenant?.storeCity)) {
    const k = o.tenant!.storeCity!
    const curr = cityMap.get(k) ?? { city: k, count: 0 }
    curr.count++
    cityMap.set(k, curr)
  }
  const topCities = [...cityMap.values()].sort((a, b) => b.count - a.count).slice(0, 10)

  const totalAccepted = offers.filter((o) => o.status === 'accepted').length
  const totalFees = offers
    .filter((o) => o.status === 'accepted')
    .reduce((s, o) => s + (o.order.deliveryFee ?? 0), 0)

  return NextResponse.json({
    chart: groupedByDay,
    topPilots,
    topCities,
    summary: {
      total: offers.length,
      accepted: totalAccepted,
      conversionRate: offers.length > 0 ? Math.round((totalAccepted / offers.length) * 1000) / 10 : 0,
      totalFees: Math.round(totalFees * 100) / 100,
    },
  })
}
