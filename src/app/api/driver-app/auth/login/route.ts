import { NextRequest, NextResponse } from 'next/server'
import { compare } from 'bcryptjs'
import {
  createDriverSessionToken,
  createPoolSessionToken,
  driverAccessEmail,
  issueDriverSessionCookieForRequest,
} from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'
import { logError, logEvent } from '@/lib/monitoring/app-logger'
import { errorTracker } from '@/lib/monitoring/error-tracker'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const phone = normalizeDigits(body?.phone || '')
    const pin = String(body?.pin || '').trim()

    if (phone.length < 10 || pin.length < 4) {
      return NextResponse.json(
        { error: 'Informe telefone e PIN válidos.' },
        { status: 400 }
      )
    }

    const drivers = await prisma.deliveryDriver.findMany({
      where: {
        phone,
        isActive: true,
        tenant: { isBlocked: false },
      },
      select: {
        id: true,
        tenantId: true,
        name: true,
        tenant: { select: { name: true, slug: true } },
      },
      take: 5,
    })

    let authenticatedDriver: (typeof drivers)[number] | null = null
    for (const candidate of drivers) {
      const accessUser = await prisma.user.findUnique({
        where: {
          tenantId_email: {
            tenantId: candidate.tenantId,
            email: driverAccessEmail(candidate.tenantId, candidate.id),
          },
        },
        select: { password: true, isActive: true },
      })
      if (!accessUser?.password || !accessUser.isActive) continue

      const validPin = await compare(pin, accessUser.password)
      if (validPin) {
        authenticatedDriver = candidate
        break
      }
    }

    if (!authenticatedDriver) {
      const poolAccount = await prisma.driverAccount.findFirst({
        where: { phone, isPoolApproved: true },
      })
      if (poolAccount && (await compare(pin, poolAccount.pinHash))) {
        const sessionToken = createPoolSessionToken(poolAccount.id)
        logEvent('info', 'driver_auth_login_pool', { driverAccountId: poolAccount.id })
        return NextResponse.json({
          ok: true,
          sessionToken,
          mode: 'pool',
          driver: {
            id: poolAccount.id,
            name: poolAccount.name,
            phone: poolAccount.phone,
            status: poolAccount.status,
            isPoolPilot: true,
            tenantName: 'Rede iDelivery',
            tenantSlug: 'rede',
          },
        })
      }

      logEvent('warn', 'driver_auth_login_failed', { phone })
      return NextResponse.json({ error: 'Telefone ou PIN inválidos.' }, { status: 401 })
    }

    const sessionToken = createDriverSessionToken(
      authenticatedDriver.id,
      authenticatedDriver.tenantId
    )
    const response = NextResponse.json({
      ok: true,
      mode: 'store',
      /** App nativo (React Native): `Authorization: Bearer`. */
      sessionToken,
      driver: {
        id: authenticatedDriver.id,
        name: authenticatedDriver.name,
        tenantName: authenticatedDriver.tenant.name,
        tenantSlug: authenticatedDriver.tenant.slug,
      },
    })
    issueDriverSessionCookieForRequest(request, response, authenticatedDriver.id, authenticatedDriver.tenantId)
    logEvent('info', 'driver_auth_login_success', {
      driverId: authenticatedDriver.id,
      tenantId: authenticatedDriver.tenantId,
    })
    return response
  } catch (error) {
    logError('driver_auth_login_error', error)
    void errorTracker.captureException(error as Error, { scope: 'driver-auth-login' })
    return NextResponse.json({ error: 'Erro ao autenticar entregador.' }, { status: 500 })
  }
}

