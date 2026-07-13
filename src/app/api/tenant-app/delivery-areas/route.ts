import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { DeliveryZoneType } from '@prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const areas = await prisma.deliveryZone.findMany({
      where: { tenantId: auth.tenantId },
      select: {
        id: true,
        name: true,
        type: true,
        price: true,
        minOrderValue: true,
        estimatedTime: true,
        neighborhoods: true,
        radiusKm: true,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    })

    return NextResponse.json({ areas })
  } catch (e) {
    console.error('[GET /api/tenant-app/delivery-areas]', e)
    return NextResponse.json({ error: 'Erro ao carregar áreas' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      price?: number
      minOrderValue?: number
      estimatedTime?: number
      neighborhoods?: string[]
      type?: string
    }

    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
    if (body.price == null || body.price < 0) return NextResponse.json({ error: 'Taxa de entrega inválida' }, { status: 400 })

    const area = await prisma.deliveryZone.create({
      data: {
        tenantId: auth.tenantId,
        name: body.name.trim(),
        type: (body.type as DeliveryZoneType) ?? DeliveryZoneType.NEIGHBORHOOD,
        price: body.price,
        minOrderValue: body.minOrderValue ?? null,
        estimatedTime: body.estimatedTime ?? null,
        neighborhoods: body.neighborhoods ?? [],
      },
    })

    return NextResponse.json({ area }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/delivery-areas]', e)
    return NextResponse.json({ error: 'Erro ao criar área' }, { status: 500 })
  }
}
