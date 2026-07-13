/**
 * Geocodifica o endereço da loja e salva latitude/longitude automaticamente.
 * POST /api/tenant/settings/auto-geocode-store
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { buildStoreAddress, geocodeAddress, hasStoreCoordinates } from '@/lib/delivery/geocode-address'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const force = (await request.json().catch(() => ({})))?.force === true

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        storeStreet: true,
        storeNumber: true,
        storeComplement: true,
        storeNeighborhood: true,
        storeCity: true,
        storeState: true,
        storeZipCode: true,
        storeLatitude: true,
        storeLongitude: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const coordsOk = hasStoreCoordinates(tenant)
    if (!force && coordsOk) {
      return NextResponse.json({
        found: true,
        alreadySet: true,
        storeLatitude: tenant.storeLatitude,
        storeLongitude: tenant.storeLongitude,
      })
    }

    const address = buildStoreAddress(tenant)
    if (!address) {
      return NextResponse.json({
        found: false,
        reason: 'no_address',
        message: 'Cadastre o endereço da loja em Dados da loja (Perfil).',
      })
    }

    const geo = await geocodeAddress(address)
    if (!geo) {
      return NextResponse.json({
        found: false,
        reason: 'geocode_failed',
        message: 'Não foi possível localizar o endereço. Verifique os dados em Perfil.',
      })
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        storeLatitude: geo.lat,
        storeLongitude: geo.lng,
      },
    })

    return NextResponse.json({
      found: true,
      storeLatitude: geo.lat,
      storeLongitude: geo.lng,
      formattedAddress: geo.formattedAddress,
    })
  } catch (error) {
    console.error('[auto-geocode-store]', error)
    return NextResponse.json({ error: 'Erro ao localizar endereço' }, { status: 500 })
  }
}
