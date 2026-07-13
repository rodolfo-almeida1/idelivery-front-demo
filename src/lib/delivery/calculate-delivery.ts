/**
 * Motor de cálculo de frete.
 * Suporta três modos:
 *   NEIGHBORHOOD   — por bairro (zona NEIGHBORHOOD no DB)
 *   RADIUS_STRAIGHT — por raio em linha reta (haversine) + polígonos CUSTOM
 *   RADIUS_ROUTE    — por raio usando distância real de rota (Google Distance Matrix) + CUSTOM
 */

import { geocodeAddress } from '@/lib/delivery/geocode-address'
import { buildAddressGeocodeQuery, type AddressGeocodeInput } from '@/lib/delivery/build-geocode-query'
import { deliveryLabelsMatch, normalizeForMatch } from '@/lib/delivery/normalize-delivery-text'

export type DeliveryCalcMode = 'NEIGHBORHOOD' | 'RADIUS_STRAIGHT' | 'RADIUS_ROUTE'

export interface LatLng {
  lat: number
  lng: number
}

export interface DeliveryZoneInput {
  id: string
  type: 'NEIGHBORHOOD' | 'RADIUS' | 'CUSTOM' | 'EXCLUSION'
  name: string
  price: number
  estimatedTime?: number | null
  minOrderValue?: number | null
  isActive: boolean
  // NEIGHBORHOOD
  neighborhoods?: string[]
  city?: string | null
  state?: string | null
  // RADIUS / CUSTOM
  centerLatitude?: number | null
  centerLongitude?: number | null
  radiusKm?: number | null
}

export interface DeliveryCalcResult {
  found: boolean
  zone?: DeliveryZoneInput
  fee: number
  estimatedMinutes?: number | null
  distanceKm?: number
  /** Cliente dentro de polígono de exclusão */
  excluded?: boolean
}

// ─── Haversine ───────────────────────────────────────────────────────────────

function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const sinLat = Math.sin(dLat / 2)
  const sinLng = Math.sin(dLng / 2)
  const chord =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng
  return R * 2 * Math.atan2(Math.sqrt(chord), Math.sqrt(1 - chord))
}

// ─── Point-in-polygon (ray casting) for CUSTOM zones ─────────────────────────

function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng,
      yi = polygon[i].lat
    const xj = polygon[j].lng,
      yj = polygon[j].lat
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function parseCustomPolygon(zone: DeliveryZoneInput): LatLng[] {
  return (zone.neighborhoods ?? [])
    .map((s) => {
      const [lat, lng] = s.split(',').map(Number)
      return isNaN(lat) || isNaN(lng) ? null : { lat, lng }
    })
    .filter(Boolean) as LatLng[]
}

/** Polígonos EXCLUSION: bloqueia entrega se o ponto estiver dentro */
function isInsideExclusionZone(zones: DeliveryZoneInput[], customerCoords: LatLng): boolean {
  for (const zone of zones.filter((z) => z.isActive && z.type === 'EXCLUSION')) {
    const polygon = parseCustomPolygon(zone)
    if (polygon.length >= 3 && pointInPolygon(customerCoords, polygon)) return true
  }
  return false
}

/** Áreas CUSTOM: ponto dentro do polígono desenhado */
function findCustomZoneByCoords(
  zones: DeliveryZoneInput[],
  customerCoords: LatLng,
  distanceKm?: number,
): DeliveryCalcResult {
  for (const zone of zones.filter((z) => z.isActive && z.type === 'CUSTOM')) {
    const polygon = parseCustomPolygon(zone)
    if (polygon.length >= 3 && pointInPolygon(customerCoords, polygon)) {
      return {
        found: true,
        zone,
        fee: zone.price,
        estimatedMinutes: zone.estimatedTime,
        distanceKm,
      }
    }
  }
  return { found: false, fee: 0, distanceKm }
}

/** Áreas CUSTOM: nome da zona ≈ bairro informado (ex.: zona "Rio dos Bois" + bairro "Rio dos bois") */
export function findCustomZoneByLabel(
  zones: DeliveryZoneInput[],
  neighborhood?: string,
  city?: string,
): DeliveryCalcResult {
  const n = normalizeForMatch(neighborhood ?? '')
  if (!n) return { found: false, fee: 0 }

  for (const zone of zones.filter((z) => z.isActive && z.type === 'CUSTOM')) {
    const zoneName = String(zone.name || '').trim()
    if (!zoneName) continue
    if (!deliveryLabelsMatch(n, zoneName)) continue
    if (city && zone.city && normalizeForMatch(zone.city) !== normalizeForMatch(city)) continue
    return { found: true, zone, fee: zone.price, estimatedMinutes: zone.estimatedTime }
  }
  return { found: false, fee: 0 }
}

async function resolveCustomerCoords(
  customerCoords: LatLng | null | undefined,
  address?: AddressGeocodeInput | null,
): Promise<LatLng | null> {
  if (
    customerCoords &&
    Number.isFinite(customerCoords.lat) &&
    Number.isFinite(customerCoords.lng)
  ) {
    return customerCoords
  }
  const query = address ? buildAddressGeocodeQuery(address) : null
  if (!query) return null
  const geo = await geocodeAddress(query)
  if (!geo) return null
  return { lat: geo.lat, lng: geo.lng }
}

// ─── By Neighborhood ─────────────────────────────────────────────────────────

export function calcByNeighborhood(
  zones: DeliveryZoneInput[],
  neighborhood: string,
  city?: string,
): DeliveryCalcResult {
  const normalized = neighborhood.trim().toLowerCase()

  const activeNeighborhoodZones = zones
    .filter((z) => z.isActive && z.type === 'NEIGHBORHOOD')
    .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))

  for (const zone of activeNeighborhoodZones) {
    const inNeighborhood = (zone.neighborhoods ?? []).some(
      (n) => n.trim().toLowerCase() === normalized,
    )
    const inCity = !city || !zone.city || zone.city.toLowerCase() === city.toLowerCase()
    if (inNeighborhood && inCity) {
      return { found: true, zone, fee: zone.price, estimatedMinutes: zone.estimatedTime }
    }
  }

  return { found: false, fee: 0 }
}

// ─── By Straight-Line Radius ──────────────────────────────────────────────────

export function calcByRadiusStraight(
  zones: DeliveryZoneInput[],
  storeCoords: LatLng,
  customerCoords: LatLng,
): DeliveryCalcResult {
  const distanceKm = haversineKm(storeCoords, customerCoords)

  const activeRadiusZones = zones
    .filter(
      (z) =>
        z.isActive &&
        z.type === 'RADIUS' &&
        z.centerLatitude != null &&
        z.centerLongitude != null &&
        z.radiusKm != null,
    )
    .sort((a, b) => (a.radiusKm ?? 0) - (b.radiusKm ?? 0))

  for (const zone of activeRadiusZones) {
    const center: LatLng = { lat: zone.centerLatitude!, lng: zone.centerLongitude! }
    const d = haversineKm(center, customerCoords)
    if (d <= zone.radiusKm!) {
      return { found: true, zone, fee: zone.price, estimatedMinutes: zone.estimatedTime, distanceKm: d }
    }
  }

  const custom = findCustomZoneByCoords(zones, customerCoords, distanceKm)
  if (custom.found) return custom

  return { found: false, fee: 0, distanceKm }
}

// ─── By Route Distance (Google Distance Matrix — server-side) ─────────────────

export async function calcByRadiusRoute(
  zones: DeliveryZoneInput[],
  storeCoords: LatLng,
  customerCoords: LatLng,
): Promise<DeliveryCalcResult> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY
  if (!apiKey) {
    // Fallback to straight-line when key is not configured
    return calcByRadiusStraight(zones, storeCoords, customerCoords)
  }

  try {
    const origin = `${storeCoords.lat},${storeCoords.lng}`
    const destination = `${customerCoords.lat},${customerCoords.lng}`
    const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${origin}&destinations=${destination}&key=${apiKey}&units=metric`
    const res = await fetch(url)
    const data = await res.json()
    const element = data?.rows?.[0]?.elements?.[0]
    if (element?.status !== 'OK') {
      return calcByRadiusStraight(zones, storeCoords, customerCoords)
    }
    const routeKm = element.distance.value / 1000
    const routeMinutes = Math.ceil(element.duration.value / 60)

    const activeRadiusZones = zones
      .filter(
        (z) =>
          z.isActive &&
          z.type === 'RADIUS' &&
          z.radiusKm != null,
      )
      .sort((a, b) => (a.radiusKm ?? 0) - (b.radiusKm ?? 0))

    for (const zone of activeRadiusZones) {
      if (routeKm <= zone.radiusKm!) {
        return {
          found: true,
          zone,
          fee: zone.price,
          estimatedMinutes: zone.estimatedTime ?? routeMinutes,
          distanceKm: routeKm,
        }
      }
    }

    const custom = findCustomZoneByCoords(zones, customerCoords, routeKm)
    if (custom.found) {
      return {
        ...custom,
        estimatedMinutes: custom.estimatedMinutes ?? routeMinutes,
      }
    }

    return { found: false, fee: 0, distanceKm: routeKm }
  } catch {
    return calcByRadiusStraight(zones, storeCoords, customerCoords)
  }
}

// ─── Main dispatcher ──────────────────────────────────────────────────────────

export interface CalcDeliveryFeeOptions {
  mode: DeliveryCalcMode
  zones: DeliveryZoneInput[]
  storeCoords?: LatLng | null
  customerNeighborhood?: string
  customerCity?: string
  customerCoords?: LatLng | null
  /** Endereço textual — geocodificado no servidor quando não há lat/lng */
  customerAddress?: AddressGeocodeInput | null
  /** Subtotal dos produtos — para aplicar isenção de frete grátis */
  subtotal?: number
  freeDeliveryMinOrderValue?: number | null
  /** Produto ou categoria do carrinho com frete grátis ativo */
  cartQualifiesForItemFreeDelivery?: boolean
}

export async function calcDeliveryFee(
  opts: CalcDeliveryFeeOptions,
): Promise<DeliveryCalcResult> {
  const {
    mode,
    zones,
    storeCoords,
    customerNeighborhood,
    customerCity,
    customerCoords,
    customerAddress,
    subtotal,
    freeDeliveryMinOrderValue,
    cartQualifiesForItemFreeDelivery,
  } = opts

  const resolvedCoords = await resolveCustomerCoords(customerCoords, customerAddress)

  if (resolvedCoords && isInsideExclusionZone(zones, resolvedCoords)) {
    return { found: false, fee: 0, excluded: true }
  }

  let result: DeliveryCalcResult

  if (mode === 'NEIGHBORHOOD') {
    result = calcByNeighborhood(zones, customerNeighborhood ?? '', customerCity)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
    if (!result.found && resolvedCoords) {
      result = findCustomZoneByCoords(zones, resolvedCoords)
    }
  } else if (mode === 'RADIUS_STRAIGHT' && storeCoords && resolvedCoords) {
    result = calcByRadiusStraight(zones, storeCoords, resolvedCoords)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
  } else if (mode === 'RADIUS_ROUTE' && storeCoords && resolvedCoords) {
    result = await calcByRadiusRoute(zones, storeCoords, resolvedCoords)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
  } else if (resolvedCoords && storeCoords) {
    result = calcByRadiusStraight(zones, storeCoords, resolvedCoords)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
  } else if (resolvedCoords) {
    result = findCustomZoneByCoords(zones, resolvedCoords)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
  } else {
    result = calcByNeighborhood(zones, customerNeighborhood ?? '', customerCity)
    if (!result.found) {
      result = findCustomZoneByLabel(zones, customerNeighborhood, customerCity)
    }
  }

  // Apply free delivery rules
  if (result.found && cartQualifiesForItemFreeDelivery) {
    result = { ...result, fee: 0 }
  } else if (
    result.found &&
    freeDeliveryMinOrderValue != null &&
    freeDeliveryMinOrderValue > 0 &&
    subtotal != null &&
    subtotal >= freeDeliveryMinOrderValue
  ) {
    result = { ...result, fee: 0 }
  }

  return result
}
