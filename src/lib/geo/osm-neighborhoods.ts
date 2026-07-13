/**
 * Lista de bairros/subdivisões urbanas por município (OpenStreetMap / Overpass).
 * Extraído da rota /api/neighborhoods-by-city para reutilizar no sync de zonas.
 */

const OSM_NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const OSM_OVERPASS_URL = 'https://overpass-api.de/api/interpreter'
const CACHE_TTL_MS = 1000 * 60 * 60 * 24
/** v4: filtra place=district, admin_level=9 e nome igual ao município (evita cidade inteira + distrito rural). */
const CACHE_VERSION = 'v4-filter-district-city-self'

const neighborhoodCache = new Map<string, { neighborhoods: string[]; expiresAt: number }>()

const UF_TO_STATE_NAME: Record<string, string> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
}

export function normalizeOsmNeighborhoodKey(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function dedupeNeighborhoods(list: string[]) {
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of list) {
    const v = String(item || '').trim()
    if (!v) continue
    const key = normalizeOsmNeighborhoodKey(v)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(v)
  }
  return out.sort((a, b) => a.localeCompare(b))
}

type NominatimHit = {
  osm_id?: number
  osm_type?: string
  display_name?: string
  lat?: string
  lon?: string
  boundingbox?: string[]
  class?: string
  type?: string
  importance?: number
}

function overpassAreaId(osmType: string | undefined, osmId: number): number | null {
  const t = (osmType || '').toLowerCase()
  if (t === 'relation') return 3_600_000_000 + osmId
  if (t === 'way') return 2_400_000_000 + osmId
  return null
}

function escapeOverpassString(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function pickCityHit(results: NominatimHit[], city: string, state?: string): NominatimHit | null {
  if (!Array.isArray(results) || results.length === 0) return null
  const cityN = normalizeOsmNeighborhoodKey(city)
  const stateUp = state?.trim().toUpperCase()
  const stateName = stateUp ? UF_TO_STATE_NAME[stateUp] : undefined

  const matchesLocation = (h: NominatimHit) => {
    const d = normalizeOsmNeighborhoodKey(h.display_name || '')
    if (!d.includes(cityN)) return false
    if (!stateUp) return true
    if (d.includes(normalizeOsmNeighborhoodKey(stateUp))) return true
    if (stateName && d.includes(normalizeOsmNeighborhoodKey(stateName))) return true
    return false
  }

  const candidates = results.filter(matchesLocation)
  const pool = candidates.length > 0 ? candidates : results

  const rank = (h: NominatimHit) => {
    const t = (h.osm_type || '').toLowerCase()
    let score = h.importance ?? 0
    if (t === 'relation') score += 100
    else if (t === 'way') score += 50
    if (h.class === 'boundary' && h.type === 'administrative') score += 80
    if (h.type === 'city' || h.type === 'town' || h.type === 'municipality') score += 40
    return score
  }

  return [...pool].sort((a, b) => rank(b) - rank(a))[0] ?? null
}

async function fetchCityFromNominatim(city: string, state?: string): Promise<NominatimHit | null> {
  const query = state ? `${city}, ${state}, Brasil` : `${city}, Brasil`
  const url = `${OSM_NOMINATIM_URL}?format=jsonv2&countrycodes=br&limit=12&q=${encodeURIComponent(query)}`
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'iDelivery/1.0 (support@idelivery.app)',
    },
    cache: 'no-store',
  })
  if (!res.ok) return null
  const data = (await res.json().catch(() => [])) as NominatimHit[]
  if (!Array.isArray(data) || data.length === 0) return null
  return pickCityHit(data, city, state)
}

function parseBbox(hit: NominatimHit): { south: number; west: number; north: number; east: number } | null {
  const bb = hit.boundingbox
  if (!bb || bb.length < 4) return null
  const south = Number(bb[0])
  const north = Number(bb[1])
  const west = Number(bb[2])
  const east = Number(bb[3])
  if ([south, north, west, east].some((n) => Number.isNaN(n))) return null
  return { south, west, north, east }
}

/** Bairros urbanos: suburb, neighbourhood, quarter — sem "district" (distritos rurais IBGE no OSM). */
const PLACE_FILTER_SUBURB = 'suburb|neighbourhood|quarter'

function overpassNeighborhoodsQueryUrban(areaClause: string) {
  return `
[out:json][timeout:45];
${areaClause}
(
  relation["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  way["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  node["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  relation["boundary"="administrative"]["admin_level"~"10|11"](area.city);
  way["boundary"="administrative"]["admin_level"~"10|11"](area.city);
);
out tags center;
`
}

function overpassNeighborhoodsBboxUrban(south: number, west: number, north: number, east: number) {
  return `
[out:json][timeout:45];
(
  relation["place"~"${PLACE_FILTER_SUBURB}"](${south},${west},${north},${east});
  way["place"~"${PLACE_FILTER_SUBURB}"](${south},${west},${north},${east});
  node["place"~"${PLACE_FILTER_SUBURB}"](${south},${west},${north},${east});
  relation["boundary"="administrative"]["admin_level"~"10|11"](${south},${west},${north},${east});
  way["boundary"="administrative"]["admin_level"~"10|11"](${south},${west},${north},${east});
);
out tags center;
`
}

function overpassNeighborhoodsAroundUrban(lat: number, lon: number, radiusM: number) {
  return `
[out:json][timeout:45];
(
  relation["place"~"${PLACE_FILTER_SUBURB}"](around:${radiusM},${lat},${lon});
  way["place"~"${PLACE_FILTER_SUBURB}"](around:${radiusM},${lat},${lon});
  node["place"~"${PLACE_FILTER_SUBURB}"](around:${radiusM},${lat},${lon});
);
out tags center;
`
}

type OsmElementTags = {
  name?: string
  official_name?: string
  place?: string
  admin_level?: string
}

/**
 * Extrai nomes do Overpass excluindo distritos rurais (place=district, admin 9) e o próprio nome do município.
 */
function collectFilteredNeighborhoodNames(
  elements: Array<{ tags?: OsmElementTags }> | undefined,
  cityCanonical: string
): string[] {
  const cityK = normalizeOsmNeighborhoodKey(cityCanonical)
  const out: string[] = []
  for (const el of elements || []) {
    const tags = el.tags || {}
    const place = String(tags.place || '').toLowerCase()
    if (place === 'district') continue
    const al = String(tags.admin_level || '').trim()
    if (al === '9') continue
    const raw = String(tags.name || tags.official_name || '').trim()
    if (!raw) continue
    const nk = normalizeOsmNeighborhoodKey(raw)
    if (cityK && nk === cityK) continue
    if (/^distrito\s+rural\b/i.test(raw)) continue
    if (/^distrito\s+de\b/i.test(raw)) continue
    if (/\bdistrito\s+rural\b/i.test(raw)) continue
    out.push(raw)
  }
  return dedupeNeighborhoods(out)
}

async function runOverpass(query: string, cityCanonical: string): Promise<string[]> {
  const res = await fetch(OSM_OVERPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'application/json',
      'User-Agent': 'iDelivery/1.0 (support@idelivery.app)',
    },
    body: `data=${encodeURIComponent(query)}`,
    cache: 'no-store',
  })
  if (!res.ok) return []
  const data = (await res.json().catch(() => ({}))) as {
    elements?: Array<{ tags?: OsmElementTags }>
  }
  return collectFilteredNeighborhoodNames(data.elements, cityCanonical)
}

async function fetchNeighborhoodsByNameFallbackUrban(cityName: string): Promise<string[]> {
  const safe = escapeOverpassString(cityName.trim())
  if (!safe) return []
  const query = `
[out:json][timeout:35];
area["name"="${safe}"]["admin_level"~"7|8|9"]["boundary"="administrative"]->.city;
(
  relation["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  way["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  node["place"~"${PLACE_FILTER_SUBURB}"](area.city);
  relation["boundary"="administrative"]["admin_level"~"10|11"](area.city);
  way["boundary"="administrative"]["admin_level"~"10|11"](area.city);
);
out tags center;
`
  return runOverpass(query, cityName)
}

async function fetchNeighborhoodsFromOsmHit(hit: NominatimHit, cityLabel: string): Promise<string[]> {
  const osmId = typeof hit.osm_id === 'number' ? hit.osm_id : Number(hit.osm_id)

  if (!Number.isFinite(osmId)) {
    return fetchNeighborhoodsByNameFallbackUrban(cityLabel)
  }

  const areaId = overpassAreaId(hit.osm_type, osmId)
  if (areaId !== null) {
    const clause = `area(${areaId})->.city;`
    const fromUrban = await runOverpass(overpassNeighborhoodsQueryUrban(clause), cityLabel)
    if (fromUrban.length > 0) return fromUrban
  }

  const bbox = parseBbox(hit)
  if (bbox) {
    const pad = 0.02
    const s = bbox.south - pad
    const n = bbox.north + pad
    const w = bbox.west - pad
    const e = bbox.east + pad
    const urbanB = await runOverpass(overpassNeighborhoodsBboxUrban(s, w, n, e), cityLabel)
    if (urbanB.length > 0) return urbanB
  }

  const lat = Number(hit.lat)
  const lon = Number(hit.lon)
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    const aroundU = await runOverpass(overpassNeighborhoodsAroundUrban(lat, lon, 12_000), cityLabel)
    if (aroundU.length > 0) return aroundU
    const aroundW = await runOverpass(overpassNeighborhoodsAroundUrban(lat, lon, 28_000), cityLabel)
    if (aroundW.length > 0) return aroundW
  }

  return fetchNeighborhoodsByNameFallbackUrban(cityLabel)
}

export type FetchNeighborhoodsResult = {
  neighborhoods: string[]
  cityName: string
  source: 'cache' | 'osm'
}

/**
 * Busca nomes de bairros (lista ordenada, sem duplicatas).
 * Usa cache em memória (por processo) — adequado para API routes e sync.
 */
export async function fetchNeighborhoodNamesForCity(city: string, state?: string): Promise<FetchNeighborhoodsResult> {
  const c = city.trim()
  const st = state?.trim().toUpperCase() || ''
  if (c.length < 2) {
    return { neighborhoods: [], cityName: c, source: 'osm' }
  }

  const cacheKey = `${CACHE_VERSION}::${normalizeOsmNeighborhoodKey(c)}::${st}`
  const cached = neighborhoodCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return { neighborhoods: cached.neighborhoods, cityName: c, source: 'cache' }
  }

  const cityMatch = await fetchCityFromNominatim(c, st || undefined)
  if (!cityMatch) {
    return { neighborhoods: [], cityName: c, source: 'osm' }
  }

  const cityName = (cityMatch.display_name || c).split(',')[0]?.trim() || c
  const neighborhoods = await fetchNeighborhoodsFromOsmHit(cityMatch, cityName)

  neighborhoodCache.set(cacheKey, {
    neighborhoods,
    expiresAt: Date.now() + CACHE_TTL_MS,
  })

  return { neighborhoods, cityName, source: 'osm' }
}
