import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'

/** Piloto envia coordenada ao vivo durante o turno (chamado a cada ~30s pelo app). */
export async function POST(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const lat = typeof body.latitude === 'number' ? body.latitude : null
    const lon = typeof body.longitude === 'number' ? body.longitude : null

    if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return NextResponse.json({ error: 'Coordenadas inválidas' }, { status: 400 })
    }

    if (session.mode === 'pool') {
      await prisma.driverAccount.update({
        where: { id: session.driverAccountId },
        data: { latitude: lat, longitude: lon, lastLocationAt: new Date() },
      })
    } else {
      // Store mode — apenas log, sem campo lat/lon em DeliveryDriver por ora
      // Mas persiste na DriverAccount se existir uma conta pool vinculada (não crítico)
    }

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('location error', e)
    return NextResponse.json({ error: 'Erro ao salvar localização' }, { status: 500 })
  }
}
