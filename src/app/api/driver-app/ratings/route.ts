import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { resolveDriverContext } from '@/lib/driver-app/session'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  const session = getDriverSessionFromRequest(request)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const ctx = await resolveDriverContext(session)
  if (!ctx || ctx.mode !== 'pool')
    return NextResponse.json({ error: 'Apenas pilotos da rede' }, { status: 403 })

  const ratings = await prisma.driverRating.findMany({
    where: { driverAccountId: ctx.driverAccountId },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      stars: true,
      comment: true,
      createdAt: true,
      tenantId: true,
    },
  })

  const avg =
    ratings.length > 0
      ? Math.round((ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) * 10) / 10
      : null

  return NextResponse.json({ ratings, average: avg, total: ratings.length })
}
