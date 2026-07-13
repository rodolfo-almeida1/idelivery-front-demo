import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { clearGarcomSessionCookie, verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'
import { readGarcomSessionToken } from '@/lib/presencial/presencial-access'

export async function POST(request: NextRequest) {
  const raw = readGarcomSessionToken(request)
  const session = raw ? verifyGarcomSessionToken(raw) : null

  if (session) {
    await prisma.presencialWaiter.updateMany({
      where: { id: session.waiterId, tenantId: session.tenantId },
      data: { pushToken: null, pushTokenUpdatedAt: null },
    })
  }

  const res = NextResponse.json({ ok: true })
  clearGarcomSessionCookie(res)
  return res
}
