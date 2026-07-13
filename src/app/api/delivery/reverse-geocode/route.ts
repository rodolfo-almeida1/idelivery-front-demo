/**
 * Geocodificação reversa (lat/lng → endereço) para checkout público.
 * GET /api/delivery/reverse-geocode?lat=&lng=
 */
import { NextRequest, NextResponse } from 'next/server'
import { reverseGeocodeAddress } from '@/lib/delivery/geocode-address'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const lat = Number(searchParams.get('lat'))
  const lng = Number(searchParams.get('lng'))

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json({ error: 'Coordenadas inválidas' }, { status: 400 })
  }

  if (!process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()) {
    return NextResponse.json({ error: 'Serviço de mapa indisponível' }, { status: 503 })
  }

  try {
    const geo = await reverseGeocodeAddress(lat, lng)
    if (!geo) {
      return NextResponse.json({ found: false })
    }

    return NextResponse.json({
      found: true,
      lat: geo.lat,
      lng: geo.lng,
      street: geo.street,
      number: geo.number,
      neighborhood: geo.neighborhood,
      city: geo.city,
      state: geo.state,
      formattedAddress: geo.formattedAddress,
    })
  } catch (error) {
    console.error('[reverse-geocode]', error)
    return NextResponse.json({ error: 'Erro ao buscar endereço' }, { status: 500 })
  }
}
