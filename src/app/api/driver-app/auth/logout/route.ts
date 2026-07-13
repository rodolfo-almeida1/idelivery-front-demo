import { NextRequest, NextResponse } from 'next/server'
import { clearDriverSessionCookie, getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'

export async function POST(request: NextRequest) {
  const session = getDriverSessionFromRequest(request)
  if (session?.mode === 'store' && session.driverId) {
    await prisma.deliveryDriver
      .updateMany({
        where: { id: session.driverId },
        data: { pushToken: null, pushTokenUpdatedAt: null },
      })
      .catch(() => undefined)
  } else if (session?.mode === 'pool') {
    await prisma.driverAccount
      .update({
        where: { id: session.driverAccountId },
        data: { pushToken: null, status: 'offline' },
      })
      .catch(() => undefined)
  }

  const response = NextResponse.json({ ok: true })
  clearDriverSessionCookie(response)
  return response
}

