import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const { searchParams } = new URL(request.url)
  const search = searchParams.get('q') || ''
  const status = searchParams.get('status') || 'all'
  const page = Math.max(1, Number(searchParams.get('page') || '1'))
  const perPage = 20
  const from = searchParams.get('from') ? new Date(searchParams.get('from')!) : undefined
  const to = searchParams.get('to') ? new Date(searchParams.get('to')!) : undefined

  const where: Record<string, unknown> = {}
  if (status !== 'all') where.status = status
  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    }
  }
  if (search) {
    where.OR = [
      { acceptedBy: { name: { contains: search, mode: 'insensitive' } } },
      { acceptedBy: { phone: { contains: search } } },
      { tenant: { name: { contains: search, mode: 'insensitive' } } },
      { order: { deliveryAddress: { contains: search, mode: 'insensitive' } } },
    ]
  }

  const [offers, total] = await Promise.all([
    prisma.deliveryOffer.findMany({
      where,
      skip: (page - 1) * perPage,
      take: perPage,
      orderBy: { createdAt: 'desc' },
      include: {
        acceptedBy: { select: { name: true, phone: true, vehicleType: true } },
        tenant: { select: { name: true, storeCity: true, storeState: true } },
        order: {
          select: {
            orderNumber: true,
            total: true,
            deliveryFee: true,
            deliveryAddress: true,
            status: true,
            createdAt: true,
            customerName: true,
          },
        },
      },
    }),
    prisma.deliveryOffer.count({ where }),
  ])

  return NextResponse.json({ offers, total, page, pages: Math.ceil(total / perPage) })
}
