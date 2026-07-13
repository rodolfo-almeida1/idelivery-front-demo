import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const { searchParams } = new URL(request.url)
  const search = searchParams.get('q') || ''
  const filter = searchParams.get('filter') || 'all' // all | enabled | disabled

  const where: Record<string, unknown> = {}
  if (filter === 'enabled') where.driverPoolEnabled = true
  if (filter === 'disabled') where.driverPoolEnabled = false
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { storeCity: { contains: search, mode: 'insensitive' } },
      { storeState: { contains: search, mode: 'insensitive' } },
    ]
  }

  const tenants = await prisma.tenant.findMany({
    where: { status: 'ACTIVE', ...where },
    orderBy: [{ driverPoolEnabled: 'desc' }, { storeCity: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      storeCity: true,
      storeState: true,
      storeNeighborhood: true,
      logo: true,
      driverPoolEnabled: true,
      status: true,
      _count: {
        select: {
          deliveryOffers: true,
          deliveryDrivers: true,
        },
      },
    },
  })

  return NextResponse.json({ tenants })
}
