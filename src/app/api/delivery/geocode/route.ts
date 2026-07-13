/**
 * API de geocode server-side.
 * Converte endereço em lat/lng e retorna bairro/cidade para validação.
 */
import { NextRequest, NextResponse } from 'next/server'
import { geocodeAddress } from '@/lib/delivery/geocode-address'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const address = searchParams.get('address')

  if (!address) {
    return NextResponse.json({ error: 'Endereço obrigatório' }, { status: 400 })
  }

  if (!process.env.GOOGLE_MAPS_SERVER_API_KEY?.trim()) {
    return NextResponse.json({ error: 'Google Maps não configurado' }, { status: 503 })
  }

  try {
    const geo = await geocodeAddress(address)
    if (!geo) {
      return NextResponse.json({ found: false })
    }

    return NextResponse.json({
      found: true,
      lat: geo.lat,
      lng: geo.lng,
      neighborhood: geo.neighborhood,
      city: geo.city,
      state: geo.state,
      formattedAddress: geo.formattedAddress,
    })
  } catch (error) {
    console.error('[geocode]', error)
    return NextResponse.json({ error: 'Erro ao geocodificar endereço' }, { status: 500 })
  }
}
