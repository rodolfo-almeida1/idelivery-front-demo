/**
 * API pública de cálculo de frete.
 * Chamada pelo checkout e pelo WhatsApp para calcular o frete.
 * POST /api/delivery/calc
 * Body: { tenantSlug, neighborhood?, city?, lat?, lng?, subtotal? }
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { calcDeliveryFee, DeliveryCalcMode, DeliveryZoneInput, LatLng } from '@/lib/delivery/calculate-delivery'
import { cartQualifiesForItemFreeDelivery } from '@/lib/delivery/cart-free-delivery'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      tenantSlug,
      tenantId: bodyTenantId,
      neighborhood,
      city,
      lat,
      lng,
      subtotal,
      productIds,
      street,
      number,
      state,
      complement,
    } = body

    let tenant: {
      id: string
      deliveryCalculationMode: string
      storeLatitude: number | null
      storeLongitude: number | null
      freeDeliveryMinOrderValue: number | null
      deliveryEnabled: boolean
    } | null = null

    if (tenantSlug) {
      tenant = await prisma.tenant.findUnique({
        where: { slug: tenantSlug },
        select: {
          id: true,
          deliveryCalculationMode: true,
          storeLatitude: true,
          storeLongitude: true,
          freeDeliveryMinOrderValue: true,
          deliveryEnabled: true,
        },
      })
    } else if (bodyTenantId) {
      tenant = await prisma.tenant.findUnique({
        where: { id: bodyTenantId },
        select: {
          id: true,
          deliveryCalculationMode: true,
          storeLatitude: true,
          storeLongitude: true,
          freeDeliveryMinOrderValue: true,
          deliveryEnabled: true,
        },
      })
    }

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    if (!tenant.deliveryEnabled) {
      return NextResponse.json({ found: false, fee: 0, reason: 'delivery_disabled' })
    }

    const rawZones = await prisma.deliveryZone.findMany({
      where: { tenantId: tenant.id, isActive: true },
    })

    const zones: DeliveryZoneInput[] = rawZones.map((z) => ({
      id: z.id,
      type: z.type as 'NEIGHBORHOOD' | 'RADIUS' | 'CUSTOM' | 'EXCLUSION',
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
    }))

    const mode = (tenant.deliveryCalculationMode ?? 'NEIGHBORHOOD') as DeliveryCalcMode
    const storeCoords: LatLng | null =
      tenant.storeLatitude != null && tenant.storeLongitude != null
        ? { lat: tenant.storeLatitude, lng: tenant.storeLongitude }
        : null
    const customerCoords: LatLng | null =
      lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null

    const ids = Array.isArray(productIds)
      ? productIds.filter((id: unknown) => typeof id === 'string' && id.trim())
      : []
    const cartFreeDelivery =
      ids.length > 0 ? await cartQualifiesForItemFreeDelivery(tenant.id, ids) : false

    const result = await calcDeliveryFee({
      mode,
      zones,
      storeCoords,
      customerNeighborhood: neighborhood,
      customerCity: city,
      customerCoords,
      customerAddress: {
        street: street != null ? String(street) : undefined,
        number: number != null ? String(number) : undefined,
        neighborhood: neighborhood != null ? String(neighborhood) : undefined,
        city: city != null ? String(city) : undefined,
        state: state != null ? String(state) : undefined,
        complement: complement != null ? String(complement) : undefined,
      },
      subtotal: subtotal != null ? Number(subtotal) : undefined,
      freeDeliveryMinOrderValue: tenant.freeDeliveryMinOrderValue,
      cartQualifiesForItemFreeDelivery: cartFreeDelivery,
    })

    return NextResponse.json({
      found: result.found,
      fee: result.fee,
      excluded: result.excluded === true,
      estimatedMinutes: result.estimatedMinutes ?? null,
      distanceKm: result.distanceKm ?? null,
      zone: result.zone
        ? { id: result.zone.id, name: result.zone.name, type: result.zone.type }
        : null,
    })
  } catch (error) {
    console.error('[delivery/calc]', error)
    return NextResponse.json({ error: 'Erro ao calcular frete' }, { status: 500 })
  }
}
