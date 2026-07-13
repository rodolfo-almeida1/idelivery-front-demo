import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { decodeGooglePolyline } from '@/lib/google/decode-polyline'
import { logError } from '@/lib/monitoring/app-logger'

type Coord = { lat: number; lng: number }

function mapsKey(): string | null {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ||
    null
  )
}

function parseCoord(v: unknown): Coord | null {
  if (!v || typeof v !== 'object') return null
  const lat = Number((v as Coord).lat)
  const lng = Number((v as Coord).lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat, lng }
}

export async function POST(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const key = mapsKey()
    if (!key) {
      return NextResponse.json({ error: 'Mapas não configurados no servidor.' }, { status: 503 })
    }

    const body = await request.json()
    const origin = parseCoord(body?.origin)
    const destination = parseCoord(body?.destination)
    if (!origin || !destination) {
      return NextResponse.json({ error: 'Origem e destino são obrigatórios.' }, { status: 400 })
    }

    const waypointsRaw: unknown[] = Array.isArray(body?.waypoints) ? body.waypoints : []
    const waypoints = waypointsRaw
      .map((item) => parseCoord(item))
      .filter((w: Coord | null): w is Coord => w != null)
    const optimize = Boolean(body?.optimizeWaypoints)

    const params = new URLSearchParams({
      origin: `${origin.lat},${origin.lng}`,
      destination: `${destination.lat},${destination.lng}`,
      mode: 'driving',
      key,
      language: 'pt-BR',
      region: 'br',
    })

    if (waypoints.length > 0) {
      const prefix = optimize ? 'optimize:true|' : ''
      const wp = waypoints.map((w) => `${w.lat},${w.lng}`).join('|')
      params.set('waypoints', `${prefix}${wp}`)
    }

    const url = `https://maps.googleapis.com/maps/api/directions/json?${params.toString()}`
    const res = await fetch(url, { next: { revalidate: 0 } })
    const data = (await res.json()) as {
      status?: string
      routes?: Array<{
        overview_polyline?: { points?: string }
        legs?: Array<{ distance?: { value: number }; duration?: { value: number } }>
        waypoint_order?: number[]
      }>
      error_message?: string
    }

    if (data.status !== 'OK' || !data.routes?.[0]) {
      return NextResponse.json(
        {
          error: data.error_message || `Directions: ${data.status || 'UNKNOWN'}`,
        },
        { status: 502 }
      )
    }

    const route = data.routes[0]
    const encoded = route.overview_polyline?.points
    if (!encoded) {
      return NextResponse.json({ error: 'Rota sem geometria.' }, { status: 502 })
    }

    const points = decodeGooglePolyline(encoded).map((p) => ({
      latitude: p.lat,
      longitude: p.lng,
    }))

    let distanceMeters = 0
    let durationSeconds = 0
    for (const leg of route.legs || []) {
      distanceMeters += leg.distance?.value ?? 0
      durationSeconds += leg.duration?.value ?? 0
    }

    return NextResponse.json({
      points,
      distanceMeters,
      durationSeconds,
      waypointOrder: route.waypoint_order ?? [],
    })
  } catch (error) {
    logError('driver_directions_error', error)
    return NextResponse.json({ error: 'Erro ao calcular rota.' }, { status: 500 })
  }
}
