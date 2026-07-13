/**
 * Geocodificação de endereço da loja (Google Geocoding API, server-side).
 */

export type StoreAddressFields = {
  storeStreet?: string | null
  storeNumber?: string | null
  storeComplement?: string | null
  storeNeighborhood?: string | null
  storeCity?: string | null
  storeState?: string | null
  storeZipCode?: string | null
}

export function buildStoreAddress(t: StoreAddressFields): string | null {
  const city = String(t.storeCity ?? '').trim()
  const street = String(t.storeStreet ?? '').trim()
  const neighborhood = String(t.storeNeighborhood ?? '').trim()
  if (!city && !street && !neighborhood) return null

  const parts = [
    street,
    t.storeNumber ? String(t.storeNumber).trim() : '',
    neighborhood,
    city,
    t.storeState ? String(t.storeState).trim() : '',
    t.storeZipCode ? String(t.storeZipCode).trim() : '',
  ].filter(Boolean)

  if (!parts.length) return null
  const base = parts.join(', ')
  return /brasil|brazil/i.test(base) ? base : `${base}, Brasil`
}

/** Coordenadas plausíveis (evita 0,0 e pontos fora do território brasileiro). */
export function isValidStoreCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined
): boolean {
  if (lat == null || lng == null) return false
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (Math.abs(lat) < 0.05 && Math.abs(lng) < 0.05) return false
  // Caixa ampla Brasil (inclui ilhas)
  if (lat < -35 || lat > 6 || lng < -75 || lng > -28) return false
  return true
}

export function hasStoreCoordinates(t: {
  storeLatitude?: number | null
  storeLongitude?: number | null
}): boolean {
  return isValidStoreCoordinates(t.storeLatitude, t.storeLongitude)
}

export function getStoreCoords(t: {
  storeLatitude?: number | null
  storeLongitude?: number | null
}): { lat: number; lng: number } | null {
  if (!hasStoreCoordinates(t)) return null
  return { lat: t.storeLatitude as number, lng: t.storeLongitude as number }
}

export type GeocodeResult = {
  lat: number
  lng: number
  street?: string | null
  number?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
  formattedAddress?: string
}

export type ReverseGeocodeResult = GeocodeResult & {
  street?: string | null
  number?: string | null
}

export function parseAddressComponents(
  components: { long_name: string; short_name: string; types: string[] }[] | undefined
) {
  const get = (type: string) =>
    components?.find((c) => c.types.includes(type))?.long_name ?? null
  const getShort = (type: string) =>
    components?.find((c) => c.types.includes(type))?.short_name ?? null

  const street =
    get('route') ??
    get('street_address') ??
    get('premise') ??
    get('establishment')
  const number = getShort('street_number') ?? get('street_number')
  const neighborhood =
    get('sublocality_level_1') ?? get('sublocality') ?? get('neighborhood') ?? get('political')
  const city = get('administrative_area_level_2') ?? get('locality')
  const state = getShort('administrative_area_level_1') ?? get('administrative_area_level_1')

  return { street, number, neighborhood, city, state }
}

export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()
  if (!apiKey) return null

  const encoded = encodeURIComponent(address)
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encoded}&key=${apiKey}&language=pt-BR`
  const res = await fetch(url)
  const data = await res.json()

  if (data.status !== 'OK' || !data.results?.length) return null

  const result = data.results[0]
  const location = result.geometry?.location as { lat: number; lng: number } | undefined
  if (location?.lat == null || location?.lng == null) return null

  const components = result.address_components as
    | { long_name: string; short_name: string; types: string[] }[]
    | undefined
  const parsed = parseAddressComponents(components)

  return {
    lat: location.lat,
    lng: location.lng,
    neighborhood: parsed.neighborhood,
    city: parsed.city,
    state: parsed.state,
    formattedAddress: result.formatted_address,
    street: parsed.street,
    number: parsed.number,
  }
}

export async function reverseGeocodeAddress(lat: number, lng: number): Promise<ReverseGeocodeResult | null> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()
  if (!apiKey) return null
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&language=pt-BR`
  const res = await fetch(url)
  const data = await res.json()

  if (data.status !== 'OK' || !data.results?.length) return null

  const result = data.results[0]
  const location = result.geometry?.location as { lat: number; lng: number } | undefined
  const components = result.address_components as
    | { long_name: string; short_name: string; types: string[] }[]
    | undefined
  const parsed = parseAddressComponents(components)

  return {
    lat: location?.lat ?? lat,
    lng: location?.lng ?? lng,
    street: parsed.street,
    number: parsed.number,
    neighborhood: parsed.neighborhood,
    city: parsed.city,
    state: parsed.state,
    formattedAddress: result.formatted_address,
  }
}
