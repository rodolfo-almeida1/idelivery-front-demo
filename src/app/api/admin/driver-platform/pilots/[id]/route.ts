import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  await requireRole('SUPER_ADMIN')

  const pilot = await prisma.driverAccount.findUnique({
    where: { id: params.id },
    include: {
      acceptedOffers: {
        include: {
          order: { select: { orderNumber: true, total: true, deliveryFee: true, deliveryAddress: true, createdAt: true, status: true } },
          tenant: { select: { name: true, storeCity: true, storeState: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
      _count: { select: { acceptedOffers: true } },
    },
  })

  if (!pilot) return NextResponse.json({ error: 'Piloto não encontrado' }, { status: 404 })

  const totalEarned = pilot.acceptedOffers
    .filter((o) => o.status === 'accepted')
    .reduce((sum, o) => sum + (o.order.deliveryFee ?? 0), 0)

  return NextResponse.json({ pilot, totalDeliveries: pilot._count.acceptedOffers, totalEarned })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  await requireRole('SUPER_ADMIN')

  const body = await request.json().catch(() => ({}))
  const data: Record<string, unknown> = {}
  if (typeof body.isPoolApproved === 'boolean') data.isPoolApproved = body.isPoolApproved
  if (typeof body.vehicleType === 'string') data.vehicleType = body.vehicleType
  if (typeof body.vehiclePlate === 'string') data.vehiclePlate = body.vehiclePlate

  if (Object.keys(data).length === 0)
    return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })

  const pilot = await prisma.driverAccount.update({
    where: { id: params.id },
    data,
    select: { id: true, name: true, isPoolApproved: true, status: true },
  })

  return NextResponse.json({ ok: true, pilot })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  await requireRole('SUPER_ADMIN')

  await prisma.driverAccount.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
