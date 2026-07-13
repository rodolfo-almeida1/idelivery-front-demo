import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const { searchParams } = new URL(request.url)
  const search = searchParams.get('q') || ''
  const status = searchParams.get('status') || 'all' // all | approved | pending | online
  const page = Math.max(1, Number(searchParams.get('page') || '1'))
  const perPage = 20

  const where: Record<string, unknown> = {}
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { phone: { contains: search } },
    ]
  }
  if (status === 'approved') where.isPoolApproved = true
  if (status === 'pending') where.isPoolApproved = false
  if (status === 'online') where.status = { not: 'offline' }

  const [pilots, total] = await Promise.all([
    prisma.driverAccount.findMany({
      where,
      skip: (page - 1) * perPage,
      take: perPage,
      orderBy: { createdAt: 'desc' },
      include: {
        acceptedOffers: {
          where: { status: 'accepted' },
          select: {
            id: true,
            acceptedAt: true,
            order: { select: { total: true, deliveryFee: true } },
            tenant: { select: { name: true, storeCity: true } },
          },
          orderBy: { acceptedAt: 'desc' },
          take: 5,
        },
        _count: { select: { acceptedOffers: true } },
      },
    }),
    prisma.driverAccount.count({ where }),
  ])

  const pilotsWithStats = pilots.map((pilot) => ({
    id: pilot.id,
    name: pilot.name,
    phone: pilot.phone,
    vehicleType: pilot.vehicleType,
    vehiclePlate: pilot.vehiclePlate,
    status: pilot.status,
    isPoolApproved: pilot.isPoolApproved,
    createdAt: pilot.createdAt,
    totalDeliveries: pilot._count.acceptedOffers,
    lastDeliveries: pilot.acceptedOffers,
  }))

  return NextResponse.json({ pilots: pilotsWithStats, total, page, pages: Math.ceil(total / perPage) })
}
