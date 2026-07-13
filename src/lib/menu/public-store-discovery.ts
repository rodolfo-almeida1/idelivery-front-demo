import { TenantStatus } from '@prisma/client'
import {
  calcDeliveryFee,
  type DeliveryCalcMode,
  type DeliveryZoneInput,
  type LatLng,
} from '@/lib/delivery/calculate-delivery'
import { reverseGeocodeAddress } from '@/lib/delivery/geocode-address'
import { normalizeForMatch } from '@/lib/delivery/normalize-delivery-text'
import {
  isStoreOperationallyPaused,
  isSubscriptionAccountBlocked,
} from '@/lib/tenant/blocking'
import { URLS } from '@/lib/constants/domains'

export type CustomerAreaInput = {
  lat?: number | null
  lng?: number | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
}

export type ResolvedCustomerArea = {
  lat: number | null
  lng: number | null
  neighborhood: string
  city: string
  state: string | null
  formattedAddress: string | null
}

export type StoreDiscoveryServiceStatus =
  | 'delivery'
  | 'pickup_only'
  | 'unavailable'
  | 'paused'

export type StoreDiscoveryItem = {
  slug: string
  name: string
  logo: string | null
  storeCity: string | null
  storeNeighborhood: string | null
  serviceStatus: StoreDiscoveryServiceStatus
  statusLabel: string
  deliveryFee: number | null
  estimatedMinutes: number | null
  menuHref: string
}

export type TenantDiscoveryRow = {
  id: string
  name: string
  slug: string
  logo: string | null
  storeCity: string | null
  storeState: string | null
  storeNeighborhood: string | null
  storeLatitude: number | null
  storeLongitude: number | null
  deliveryEnabled: boolean
  pickupEnabled: boolean
  deliveryCalculationMode: string
  freeDeliveryMinOrderValue: number | null
  status: TenantStatus
  isBlocked: boolean
  blockedReason: string | null
  storePaused: boolean
  subscriptionPlan: string | null
  subscriptionEnds: Date | null
}

export function citiesMatch(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const na = normalizeForMatch(a ?? '')
  const nb = normalizeForMatch(b ?? '')
  return na.length >= 2 && nb.length >= 2 && na === nb
}

export async function resolveCustomerArea(
  input: CustomerAreaInput
): Promise<ResolvedCustomerArea | null> {
  const lat = input.lat != null ? Number(input.lat) : null
  const lng = input.lng != null ? Number(input.lng) : null
  const hasCoords = lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)

  if (hasCoords) {
    const geo = await reverseGeocodeAddress(lat!, lng!)
    if (geo) {
      return {
        lat: geo.lat,
        lng: geo.lng,
        neighborhood: geo.neighborhood?.trim() || input.neighborhood?.trim() || '',
        city: geo.city?.trim() || input.city?.trim() || '',
        state: geo.state?.trim() || input.state?.trim() || null,
        formattedAddress: geo.formattedAddress ?? null,
      }
    }
  }

  const city = input.city?.trim() || ''
  const neighborhood = input.neighborhood?.trim() || ''
  if (!city) return null

  return {
    lat: hasCoords ? lat : null,
    lng: hasCoords ? lng : null,
    neighborhood,
    city,
    state: input.state?.trim() || null,
    formattedAddress: [neighborhood, city, input.state].filter(Boolean).join(', ') || null,
  }
}

function mapZones(rows: Array<{
  id: string
  type: string
  name: string
  price: number
  estimatedTime: number | null
  minOrderValue: number | null
  isActive: boolean
  neighborhoods: string[]
  city: string | null
  state: string | null
  centerLatitude: number | null
  centerLongitude: number | null
  radiusKm: number | null
}>): DeliveryZoneInput[] {
  return rows.map((z) => ({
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
  }))
}

function tenantIsPaused(t: TenantDiscoveryRow): boolean {
  return (
    isStoreOperationallyPaused(t) ||
    t.status !== TenantStatus.ACTIVE ||
    isSubscriptionAccountBlocked({
      status: t.status,
      isBlocked: Boolean(t.isBlocked),
      blockedReason: t.blockedReason,
      subscriptionPlan: t.subscriptionPlan,
      subscriptionEnds: t.subscriptionEnds,
    })
  )
}

export async function evaluateTenantForCustomerArea(
  tenant: TenantDiscoveryRow,
  zones: DeliveryZoneInput[],
  area: ResolvedCustomerArea
): Promise<StoreDiscoveryItem> {
  const menuHref = `${URLS.MENU}/${tenant.slug}`
  const base = {
    slug: tenant.slug,
    name: tenant.name,
    logo: tenant.logo,
    storeCity: tenant.storeCity,
    storeNeighborhood: tenant.storeNeighborhood,
    menuHref,
    deliveryFee: null as number | null,
    estimatedMinutes: null as number | null,
  }

  if (tenantIsPaused(tenant)) {
    return {
      ...base,
      serviceStatus: 'paused',
      statusLabel: 'Fechada no momento',
    }
  }

  if (!citiesMatch(tenant.storeCity, area.city)) {
    return {
      ...base,
      serviceStatus: 'unavailable',
      statusLabel: 'Fora da sua cidade',
    }
  }

  const storeCoords: LatLng | null =
    tenant.storeLatitude != null &&
    tenant.storeLongitude != null &&
    Number.isFinite(tenant.storeLatitude) &&
    Number.isFinite(tenant.storeLongitude)
      ? { lat: tenant.storeLatitude, lng: tenant.storeLongitude }
      : null

  const customerCoords: LatLng | null =
    area.lat != null && area.lng != null ? { lat: area.lat, lng: area.lng } : null

  let delivers = false
  let fee: number | null = null
  let eta: number | null = null

  if (tenant.deliveryEnabled && zones.length > 0) {
    const mode = (tenant.deliveryCalculationMode ?? 'NEIGHBORHOOD') as DeliveryCalcMode
    const result = await calcDeliveryFee({
      mode,
      zones,
      storeCoords,
      customerNeighborhood: area.neighborhood,
      customerCity: area.city,
      customerCoords,
      customerAddress: {
        neighborhood: area.neighborhood,
        city: area.city,
        state: area.state ?? undefined,
      },
      freeDeliveryMinOrderValue: tenant.freeDeliveryMinOrderValue,
    })
    if (result.found && !result.excluded) {
      delivers = true
      fee = result.fee
      eta = result.estimatedMinutes ?? null
    }
  }

  if (delivers) {
    const feeLabel =
      fee != null && fee > 0 ? ` · entrega ${formatBrl(fee)}` : ' · entrega grátis'
    const etaLabel = eta != null && eta > 0 ? ` · ~${eta} min` : ''
    return {
      ...base,
      serviceStatus: 'delivery',
      statusLabel: `Entrega no seu bairro${feeLabel}${etaLabel}`,
      deliveryFee: fee,
      estimatedMinutes: eta,
    }
  }

  if (tenant.pickupEnabled) {
    return {
      ...base,
      serviceStatus: 'pickup_only',
      statusLabel: 'Retirada no local · sem entrega no seu bairro',
    }
  }

  return {
    ...base,
    serviceStatus: 'unavailable',
    statusLabel: 'Não entrega no seu bairro',
  }
}

export function sortDiscoveryStores(items: StoreDiscoveryItem[]): StoreDiscoveryItem[] {
  const order: Record<StoreDiscoveryServiceStatus, number> = {
    delivery: 0,
    pickup_only: 1,
    unavailable: 2,
    paused: 3,
  }
  return [...items].sort((a, b) => {
    const d = order[a.serviceStatus] - order[b.serviceStatus]
    if (d !== 0) return d
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
