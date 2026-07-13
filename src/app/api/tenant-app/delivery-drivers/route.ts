import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const drivers = await prisma.deliveryDriver.findMany({
      where: { tenantId: auth.tenantId },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        vehicleType: true,
        vehiclePlate: true,
        status: true,
        commissionRate: true,
        isActive: true,
        _count: { select: { orders: true } },
      },
      orderBy: { name: 'asc' },
    })

    return NextResponse.json({ drivers })
  } catch (e) {
    console.error('[GET /api/tenant-app/delivery-drivers]', e)
    return NextResponse.json({ error: 'Erro ao carregar entregadores' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      phone?: string
      email?: string
      vehicleType?: string
      vehiclePlate?: string
      commissionRate?: number
    }

    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
    if (!body.phone?.trim()) return NextResponse.json({ error: 'Telefone obrigatório' }, { status: 400 })

    const driver = await prisma.deliveryDriver.create({
      data: {
        tenantId: auth.tenantId,
        name: body.name.trim(),
        phone: body.phone.trim(),
        email: body.email?.trim() ?? null,
        vehicleType: body.vehicleType?.trim() ?? null,
        vehiclePlate: body.vehiclePlate?.trim() ?? null,
        commissionRate: body.commissionRate ?? null,
      },
    })

    return NextResponse.json({ driver }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/delivery-drivers]', e)
    return NextResponse.json({ error: 'Erro ao criar entregador' }, { status: 500 })
  }
}
