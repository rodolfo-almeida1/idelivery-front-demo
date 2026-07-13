import type { NextRequest } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { GARCOM_SESSION_COOKIE, verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'

export type PresencialAccess =
  | { kind: 'tenant'; tenantId: string }
  | { kind: 'waiter'; tenantId: string; waiterId: string }

/** Cookie (Web) ou `Authorization: Bearer` (app React Native). */
export function readGarcomSessionToken(request: NextRequest): string | null {
  const cookie = request.cookies.get(GARCOM_SESSION_COOKIE)?.value?.trim()
  if (cookie) return cookie
  const auth = request.headers.get('authorization')?.trim()
  if (auth?.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim()
    return token || null
  }
  return null
}

export async function resolvePresencialAccess(request: NextRequest): Promise<PresencialAccess | null> {
  const { session, tenantId } = await getSessionWithTenant(request)
  if (session?.user && tenantId) {
    return { kind: 'tenant', tenantId }
  }
  const raw = readGarcomSessionToken(request)
  if (!raw) return null
  const payload = verifyGarcomSessionToken(raw)
  if (!payload) return null
  return { kind: 'waiter', tenantId: payload.tenantId, waiterId: payload.waiterId }
}

export async function assertWaiterStillValid(access: PresencialAccess): Promise<boolean> {
  if (access.kind === 'tenant') return true
  const row = await prisma.presencialWaiter.findFirst({
    where: { id: access.waiterId, tenantId: access.tenantId, isActive: true },
    select: { id: true },
  })
  return Boolean(row)
}

export async function getTenantPresencialBasics(tenantId: string) {
  return prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      presencialEnabled: true,
      presencialGarcomEnabled: true,
    },
  })
}
