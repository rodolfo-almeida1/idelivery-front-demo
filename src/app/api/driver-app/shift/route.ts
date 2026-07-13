import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { driverIdsForPoolAccount, resolveDriverContext } from '@/lib/driver-app/session'
import { prisma } from '@/lib/prisma/client'
import { logError, logEvent } from '@/lib/monitoring/app-logger'

export async function POST(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const action = String(body?.action || '').toLowerCase()
    if (!['checkin', 'checkout'].includes(action)) {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    const ctx = await resolveDriverContext(session)
    if (!ctx) {
      return NextResponse.json({ error: 'Entregador não encontrado' }, { status: 404 })
    }

    const nextStatus = action === 'checkin' ? 'available' : 'offline'

    if (ctx.mode === 'pool') {
      if (action === 'checkout') {
        const driverIds = await driverIdsForPoolAccount(ctx.account.phone)
        const pending = await prisma.order.count({
          where: {
            deliveryDriverId: { in: driverIds },
            status: 'OUT_FOR_DELIVERY',
          },
        })
        if (pending > 0) {
          return NextResponse.json(
            { error: 'Finalize as entregas em rota antes de encerrar o turno.' },
            { status: 409 }
          )
        }
      }
      const updated = await prisma.driverAccount.update({
        where: { id: ctx.driverAccountId },
        data: { status: nextStatus },
        select: { id: true, status: true, updatedAt: true },
      })
      logEvent('info', 'driver_pool_shift', { accountId: ctx.driverAccountId, action })
      return NextResponse.json({ ok: true, action, driver: updated })
    }

    if (action === 'checkout') {
      const pendingOutForDelivery = await prisma.order.count({
        where: {
          tenantId: ctx.tenantId,
          deliveryDriverId: ctx.driverId,
          status: 'OUT_FOR_DELIVERY',
        },
      })
      if (pendingOutForDelivery > 0) {
        return NextResponse.json(
          { error: 'Finalize as entregas em rota antes de encerrar o turno.' },
          { status: 409 }
        )
      }
    }

    const updated = await prisma.deliveryDriver.update({
      where: { id: ctx.driverId },
      data: { status: nextStatus },
      select: { id: true, status: true, updatedAt: true },
    })

    logEvent('info', 'driver_shift_status_updated', {
      driverId: ctx.driverId,
      tenantId: ctx.tenantId,
      action,
    })
    return NextResponse.json({ ok: true, action, driver: updated })
  } catch (error) {
    logError('driver_shift_status_error', error)
    return NextResponse.json({ error: 'Erro ao atualizar turno.' }, { status: 500 })
  }
}
