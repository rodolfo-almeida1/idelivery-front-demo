import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'
import { logError, logEvent } from '@/lib/monitoring/app-logger'

/** Regista token FCM do dispositivo para push remoto (loja atribui entrega → notificação). */
export async function POST(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    if (!token || token.length < 10) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 400 })
    }

    if (session.mode === 'pool') {
      await prisma.driverAccount.update({
        where: { id: session.driverAccountId },
        data: { pushToken: token, pushTokenUpdatedAt: new Date() },
      })
      logEvent('info', 'driver_push_token_updated', {
        mode: 'pool',
        driverAccountId: session.driverAccountId,
        tokenLen: token.length,
      })
    } else {
      await prisma.deliveryDriver.update({
        where: { id: session.driverId },
        data: {
          pushToken: token,
          pushTokenUpdatedAt: new Date(),
        },
      })
      logEvent('info', 'driver_push_token_updated', {
        mode: 'store',
        driverId: session.driverId,
        tenantId: session.tenantId,
        tokenLen: token.length,
      })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    logError('driver_push_token_error', error)
    return NextResponse.json({ error: 'Erro ao guardar token' }, { status: 500 })
  }
}
