import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

/** Localização ao vivo de todos os pilotos com turno ativo (para mapa do admin). */
export async function GET() {
  await requireRole('SUPER_ADMIN')

  const staleThreshold = new Date(Date.now() - 5 * 60 * 1000) // 5 min

  const pilots = await prisma.driverAccount.findMany({
    where: {
      status: { not: 'offline' },
      latitude: { not: null },
      longitude: { not: null },
    },
    select: {
      id: true,
      name: true,
      phone: true,
      vehicleType: true,
      status: true,
      latitude: true,
      longitude: true,
      lastLocationAt: true,
      isPoolApproved: true,
      _count: { select: { acceptedOffers: true } },
    },
    orderBy: { lastLocationAt: 'desc' },
  })

  return NextResponse.json({
    pilots: pilots.map((p) => ({
      ...p,
      isStale: p.lastLocationAt ? p.lastLocationAt < staleThreshold : true,
    })),
  })
}
