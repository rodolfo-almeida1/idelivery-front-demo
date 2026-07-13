import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { resolveDriverContext } from '@/lib/driver-app/session'
import { mapTenantStorePayload, tenantStoreSelect } from '@/lib/driver-app/tenant-store'
import { prisma } from '@/lib/prisma/client'
import { logError } from '@/lib/monitoring/app-logger'
import { errorTracker } from '@/lib/monitoring/error-tracker'

export async function GET(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const ctx = await resolveDriverContext(session)
    if (!ctx) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const mapsApiKey =
      process.env.GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ||
      ''

    if (ctx.mode === 'pool') {
      const deliveredToday = await prisma.order.count({
        where: {
          deliveryDriver: { phone: ctx.account.phone },
          status: 'DELIVERED',
          deliveredAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      })
      return NextResponse.json({
        authenticated: true,
        mode: 'pool',
        mapsApiKey,
        walletBalance: 0,
        deliveriesToday: deliveredToday,
        driver: {
          id: ctx.account.id,
          name: ctx.account.name,
          phone: ctx.account.phone,
          status: ctx.account.status,
          vehicleType: null,
          vehiclePlate: null,
          tenantName: 'Rede iDelivery',
          tenantSlug: 'rede',
          supportPhone: null,
          proofRequired: false,
          isPoolPilot: true,
        },
      })
    }

    const driver = await prisma.deliveryDriver.findFirst({
      where: { id: ctx.driverId, tenantId: ctx.tenantId, isActive: true },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        vehicleType: true,
        vehiclePlate: true,
        tenant: { select: { ...tenantStoreSelect, driverPoolEnabled: true } },
      },
    })
    if (!driver) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    let proofRequired = false
    try {
      const globalSettings = await prisma.globalSettings.findUnique({
        where: { key: 'global' },
        select: { integrations: true },
      })
      const integrations = (globalSettings?.integrations as { driverAppOptions?: Record<string, { proofRequired?: boolean }> } | null) || {}
      proofRequired = Boolean(integrations.driverAppOptions?.[ctx.tenantId]?.proofRequired)
    } catch {
      /* ignore */
    }

    const store = mapTenantStorePayload(driver.tenant)

    return NextResponse.json({
      authenticated: true,
      mode: 'store',
      mapsApiKey,
      walletBalance: 0,
      store,
      driver: {
        id: driver.id,
        name: driver.name,
        phone: driver.phone,
        status: driver.status,
        vehicleType: driver.vehicleType,
        vehiclePlate: driver.vehiclePlate,
        tenantName: store.name,
        tenantSlug: store.slug,
        supportPhone: store.supportPhone,
        proofRequired,
        isPoolPilot: false,
        storePoolEnabled: driver.tenant.driverPoolEnabled,
      },
    })
  } catch (error) {
    logError('driver_me_error', error)
    void errorTracker.captureException(error as Error, { scope: 'driver-me' })
    return NextResponse.json({ error: 'Erro interno no app entregador.' }, { status: 500 })
  }
}
