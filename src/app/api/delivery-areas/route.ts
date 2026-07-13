import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

function parseZone(area: {
  id: string
  name: string
  type: string
  city: string | null
  state: string | null
  neighborhoods: string[]
  price: number
  minOrderValue: number | null
  estimatedTime: number | null
  isActive: boolean
  centerLatitude: number | null
  centerLongitude: number | null
  radiusKm: number | null
}) {
  return {
    id: area.id,
    name: area.name,
    type: area.type,
    city: area.city || '',
    state: area.state || '',
    neighborhoods: area.neighborhoods || [],
    deliveryFee: area.price || 0,
    minOrderValue: area.minOrderValue,
    estimatedTime: area.estimatedTime ?? null,
    isActive: area.isActive,
    centerLatitude: area.centerLatitude ?? null,
    centerLongitude: area.centerLongitude ?? null,
    radiusKm: area.radiusKm ?? null,
  }
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const areas = await prisma.deliveryZone.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    })

    return NextResponse.json({ areas: areas.map(parseZone) })
  } catch (error) {
    console.error('Error fetching delivery areas:', error)
    return NextResponse.json({ error: 'Erro ao buscar áreas de entrega' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const {
      name,
      type = 'NEIGHBORHOOD',
      city,
      state,
      neighborhoods,
      deliveryFee,
      minOrderValue,
      estimatedTime,
      isActive = true,
      centerLatitude,
      centerLongitude,
      radiusKm,
    } = body

    if (!['NEIGHBORHOOD', 'RADIUS', 'CUSTOM', 'EXCLUSION'].includes(type)) {
      return NextResponse.json({ error: 'Tipo de zona inválido' }, { status: 400 })
    }

    const displayName = name?.trim() || (type === 'NEIGHBORHOOD' && city ? `${city} - ${state || ''}` : `Zona ${type}`)

    const area = await prisma.deliveryZone.create({
      data: {
        tenantId,
        name: displayName,
        type,
        city: city?.trim() || null,
        state: state?.trim()?.toUpperCase() || null,
        neighborhoods: Array.isArray(neighborhoods) ? neighborhoods.map(String).filter(Boolean) : [],
        price: parseFloat(deliveryFee) || 0,
        minOrderValue: minOrderValue != null && minOrderValue !== '' ? parseFloat(minOrderValue) : null,
        estimatedTime: estimatedTime != null && estimatedTime !== '' ? parseInt(estimatedTime) : null,
        isActive: Boolean(isActive),
        centerLatitude: centerLatitude != null ? parseFloat(centerLatitude) : null,
        centerLongitude: centerLongitude != null ? parseFloat(centerLongitude) : null,
        radiusKm: radiusKm != null ? parseFloat(radiusKm) : null,
      },
    })

    return NextResponse.json({ area: parseZone(area) }, { status: 201 })
  } catch (error) {
    console.error('Error creating delivery area:', error)
    return NextResponse.json({ error: 'Erro ao criar área de entrega' }, { status: 500 })
  }
}
