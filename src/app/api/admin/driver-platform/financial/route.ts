import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { subDays, startOfDay, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export async function GET(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const { searchParams } = new URL(request.url)
  const range = Math.min(90, Math.max(7, Number(searchParams.get('range') || '30')))
  const pilotId = searchParams.get('pilotId') || null

  const from = startOfDay(subDays(new Date(), range))

  const offerWhere: Record<string, unknown> = {
    status: 'accepted',
    acceptedAt: { gte: from },
  }
  if (pilotId) offerWhere.acceptedByAccountId = pilotId

  const offers = await prisma.deliveryOffer.findMany({
    where: offerWhere,
    select: {
      id: true,
      acceptedAt: true,
      acceptedByAccountId: true,
      acceptedBy: { select: { name: true } },
      order: { select: { deliveryFee: true, total: true } },
      tenant: { select: { name: true } },
    },
    orderBy: { acceptedAt: 'desc' },
  })

  // Totais por piloto
  const byPilot = new Map<string, { name: string; count: number; fees: number }>()
  for (const o of offers) {
    if (!o.acceptedByAccountId) continue
    const curr = byPilot.get(o.acceptedByAccountId) ?? { name: o.acceptedBy?.name ?? '?', count: 0, fees: 0 }
    curr.count++
    curr.fees += o.order.deliveryFee ?? 0
    byPilot.set(o.acceptedByAccountId, curr)
  }

  const pilots = [...byPilot.entries()]
    .map(([id, v]) => ({ id, ...v, fees: Math.round(v.fees * 100) / 100 }))
    .sort((a, b) => b.fees - a.fees)

  // Totais por dia
  const byDay = new Map<string, { fees: number; count: number }>()
  for (const o of offers) {
    if (!o.acceptedAt) continue
    const key = format(o.acceptedAt, 'yyyy-MM-dd')
    const label = format(o.acceptedAt, 'dd/MM', { locale: ptBR })
    const curr = byDay.get(key) ?? { fees: 0, count: 0 }
    curr.fees += o.order.deliveryFee ?? 0
    curr.count++
    byDay.set(key, curr)
  }

  const chart = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      date: format(new Date(key), 'dd/MM', { locale: ptBR }),
      fees: Math.round(v.fees * 100) / 100,
      count: v.count,
    }))

  const totalFees = offers.reduce((s, o) => s + (o.order.deliveryFee ?? 0), 0)

  return NextResponse.json({
    summary: {
      totalDeliveries: offers.length,
      totalFees: Math.round(totalFees * 100) / 100,
      averageFee: offers.length > 0 ? Math.round((totalFees / offers.length) * 100) / 100 : 0,
    },
    pilots,
    chart,
    transactions: offers.slice(0, 50).map((o) => ({
      id: o.id,
      date: o.acceptedAt?.toISOString(),
      pilotName: o.acceptedBy?.name ?? '—',
      tenantName: o.tenant?.name ?? '—',
      fee: o.order.deliveryFee ?? 0,
    })),
  })
}
