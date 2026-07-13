import { NextRequest, NextResponse } from 'next/server'
import { TenantStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  evaluateTenantForCustomerArea,
  resolveCustomerArea,
  sortDiscoveryStores,
  citiesMatch,
  type TenantDiscoveryRow,
} from '@/lib/menu/public-store-discovery'
import type { DeliveryZoneInput } from '@/lib/delivery/calculate-delivery'

const MAX_TENANTS_PER_CITY = 80

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const area = await resolveCustomerArea({
      lat: body.lat,
      lng: body.lng,
      neighborhood: body.neighborhood,
      city: body.city,
      state: body.state,
    })

    if (!area?.city) {
      return NextResponse.json(
        {
          error: 'Informe sua cidade ou permita o uso da localização.',
          stores: [],
        },
        { status: 400 }
      )
    }

    if (!area.neighborhood) {
      return NextResponse.json(
        {
          error:
            'Não foi possível identificar seu bairro. Informe o bairro manualmente ou tente a localização novamente.',
          customerArea: area,
          stores: [],
        },
        { status: 400 }
      )
    }

    const tenants = await prisma.tenant.findMany({
      where: {
        status: TenantStatus.ACTIVE,
        slug: { not: '' },
        storeCity: { not: null },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        storeCity: true,
        storeState: true,
        storeNeighborhood: true,
        storeLatitude: true,
        storeLongitude: true,
        deliveryEnabled: true,
        pickupEnabled: true,
        deliveryCalculationMode: true,
        freeDeliveryMinOrderValue: true,
        status: true,
        isBlocked: true,
        blockedReason: true,
        storePaused: true,
        subscriptionPlan: true,
        subscriptionEnds: true,
      },
      take: 300,
      orderBy: { name: 'asc' },
    })

    const inCity = tenants.filter((t) => citiesMatch(t.storeCity, area.city)).slice(0, MAX_TENANTS_PER_CITY)

    if (inCity.length === 0) {
      return NextResponse.json({
        customerArea: area,
        stores: [],
        message: `Nenhuma loja cadastrada em ${area.city} no momento.`,
      })
    }

    const tenantIds = inCity.map((t) => t.id)
    const zoneRows = await prisma.deliveryZone.findMany({
      where: { tenantId: { in: tenantIds }, isActive: true },
      select: {
        tenantId: true,
        id: true,
        type: true,
        name: true,
        price: true,
        estimatedTime: true,
        minOrderValue: true,
        isActive: true,
        neighborhoods: true,
        city: true,
        state: true,
        centerLatitude: true,
        centerLongitude: true,
        radiusKm: true,
      },
    })

    const zonesByTenant = new Map<string, DeliveryZoneInput[]>()
    for (const z of zoneRows) {
      const list = zonesByTenant.get(z.tenantId) ?? []
      list.push({
        id: z.id,
        type: z.type as DeliveryZoneInput['type'],
        name: z.name,
        price: z.price,
        estimatedTime: z.estimatedTime,
        minOrderValue: z.minOrderValue,
        isActive: z.isActive,
        neighborhoods: z.neighborhoods,
        city: z.city,
        state: z.state,
        centerLatitude: z.centerLatitude,
        centerLongitude: z.centerLongitude,
        radiusKm: z.radiusKm,
      })
      zonesByTenant.set(z.tenantId, list)
    }

    const items = await Promise.all(
      inCity.map((tenant) =>
        evaluateTenantForCustomerArea(
          tenant as TenantDiscoveryRow,
          zonesByTenant.get(tenant.id) ?? [],
          area
        )
      )
    )

    return NextResponse.json({
      customerArea: area,
      stores: sortDiscoveryStores(items),
    })
  } catch (error) {
    console.error('[menu-discovery/stores]', error)
    return NextResponse.json({ error: 'Erro ao buscar lojas' }, { status: 500 })
  }
}
