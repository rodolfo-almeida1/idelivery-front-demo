import { NextRequest, NextResponse } from 'next/server'
import { fetchNeighborhoodNamesForCity } from '@/lib/geo/osm-neighborhoods'

/** API pública: retorna bairros por cidade (OpenStreetMap) com cache e fallback vazio */
export async function GET(request: NextRequest) {
  try {
    const city = request.nextUrl.searchParams.get('city')?.trim()
    const state = request.nextUrl.searchParams.get('state')?.trim().toUpperCase()

    if (!city || city.length < 2) {
      return NextResponse.json({ error: 'Informe o nome da cidade (mín. 2 caracteres)' }, { status: 400 })
    }

    const { neighborhoods, cityName, source } = await fetchNeighborhoodNamesForCity(city, state || undefined)

    if (neighborhoods.length === 0 && source === 'osm') {
      return NextResponse.json({ neighborhoods: [], message: 'Cidade não encontrada no OpenStreetMap ou sem bairros mapeados' })
    }

    return NextResponse.json({
      neighborhoods,
      source,
      cityName,
    })
  } catch (e) {
    console.error('[neighborhoods-by-city]', e)
    return NextResponse.json({ error: 'Erro ao buscar bairros' }, { status: 500 })
  }
}
