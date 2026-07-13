import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET() {
  await requireRole('SUPER_ADMIN')

  const rawRatings = await prisma.driverRating.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      driverAccount: { select: { name: true } },
      // Tenant não tem relação direta, buscamos pelo tenantId
    },
  })

  const tenantIds = [...new Set(rawRatings.map((r) => r.tenantId))]
  const tenants = await prisma.tenant.findMany({
    where: { id: { in: tenantIds } },
    select: { id: true, name: true },
  })
  const tenantMap = new Map(tenants.map((t) => [t.id, t.name]))

  const ratings = rawRatings.map((r) => ({
    id: r.id,
    pilotId: r.driverAccountId,
    pilotName: r.driverAccount.name,
    tenantName: tenantMap.get(r.tenantId) ?? r.tenantId,
    stars: r.stars,
    comment: r.comment,
    createdAt: r.createdAt.toISOString(),
  }))

  // Stats per pilot
  const byPilot = new Map<string, { pilotId: string; pilotName: string; total: number; sum: number }>()
  for (const r of ratings) {
    const curr = byPilot.get(r.pilotId) ?? { pilotId: r.pilotId, pilotName: r.pilotName, total: 0, sum: 0 }
    curr.total++
    curr.sum += r.stars
    byPilot.set(r.pilotId, curr)
  }

  const stats = [...byPilot.values()].map((s) => ({
    pilotId: s.pilotId,
    pilotName: s.pilotName,
    total: s.total,
    average: Math.round((s.sum / s.total) * 10) / 10,
  }))

  return NextResponse.json({ ratings, stats })
}
