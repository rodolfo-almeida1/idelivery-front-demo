import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { getStoreCoords } from '@/lib/delivery/geocode-address'

type RingInput = {
  id?: string
  radiusKm: number
  deliveryFee: number
  estimatedTime?: number | null
  minOrderValue?: number | null
  name?: string
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const rings: RingInput[] = Array.isArray(body?.rings) ? body.rings : []

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        storeLatitude: true,
        storeLongitude: true,
        storeStreet: true,
        storeNumber: true,
        storeNeighborhood: true,
        storeCity: true,
        storeState: true,
        storeZipCode: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const center = getStoreCoords(tenant)
    if (!center) {
      return NextResponse.json(
        { error: 'Defina a localização da loja no mapa ou em Dados da loja.' },
        { status: 400 }
      )
    }

    const normalized = rings
      .map((r, i) => {
        const radiusKm = Number(r.radiusKm)
        if (!Number.isFinite(radiusKm) || radiusKm <= 0) return null
        return {
          id: typeof r.id === 'string' ? r.id : undefined,
          radiusKm: Math.round(radiusKm * 100) / 100,
          price: Math.max(0, Number(r.deliveryFee) || 0),
          estimatedTime:
            r.estimatedTime != null && String(r.estimatedTime) !== ''
              ? parseInt(String(r.estimatedTime), 10)
              : null,
          minOrderValue:
            r.minOrderValue != null && String(r.minOrderValue) !== ''
              ? parseFloat(String(r.minOrderValue))
              : null,
          name: r.name?.trim() || `Raio ${radiusKm} km`,
          order: i,
        }
      })
      .filter(Boolean) as Array<{
      id?: string
      radiusKm: number
      price: number
      estimatedTime: number | null
      minOrderValue: number | null
      name: string
      order: number
    }>

    const existing = await prisma.deliveryZone.findMany({
      where: { tenantId, type: 'RADIUS' },
      select: { id: true },
    })
    const keepIds = new Set(normalized.map((r) => r.id).filter(Boolean) as string[])

    await prisma.$transaction(async (tx) => {
      for (const id of existing.map((z) => z.id)) {
        if (!keepIds.has(id)) {
          await tx.deliveryZone.delete({ where: { id } })
        }
      }

      for (const ring of normalized) {
        const data = {
          name: ring.name,
          type: 'RADIUS' as const,
          price: ring.price,
          estimatedTime: ring.estimatedTime,
          minOrderValue: ring.minOrderValue,
          centerLatitude: center.lat,
          centerLongitude: center.lng,
          radiusKm: ring.radiusKm,
          isActive: true,
        }

        if (ring.id && keepIds.has(ring.id)) {
          await tx.deliveryZone.update({ where: { id: ring.id }, data })
        } else {
          await tx.deliveryZone.create({
            data: { ...data, tenantId },
          })
        }
      }
    })

    const areas = await prisma.deliveryZone.findMany({
      where: { tenantId, type: 'RADIUS' },
      orderBy: { radiusKm: 'asc' },
    })

    return NextResponse.json({ success: true, count: areas.length })
  } catch (e) {
    console.error('[sync-radii]', e)
    return NextResponse.json({ error: 'Erro ao salvar raios' }, { status: 500 })
  }
}
