import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { isValidStoreCoordinates } from '@/lib/delivery/geocode-address'

/**
 * Salva coordenadas da loja a partir da geolocalização do navegador (painel Entrega).
 * Usado quando o lojista ainda não cadastrou endereço completo.
 */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const lat = Number(body?.lat)
    const lng = Number(body?.lng)

    if (!isValidStoreCoordinates(lat, lng)) {
      return NextResponse.json({ error: 'Coordenadas inválidas' }, { status: 400 })
    }

    const tenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: { storeLatitude: lat, storeLongitude: lng },
      select: { storeLatitude: true, storeLongitude: true },
    })

    return NextResponse.json({
      success: true,
      storeLatitude: tenant.storeLatitude,
      storeLongitude: tenant.storeLongitude,
    })
  } catch (e) {
    console.error('[browser-location]', e)
    return NextResponse.json({ error: 'Erro ao salvar localização' }, { status: 500 })
  }
}
