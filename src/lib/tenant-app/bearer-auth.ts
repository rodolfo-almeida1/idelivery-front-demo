import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { verifyTenantAppJwt } from '@/lib/tenant-app/jwt'
import { canAccessTenantPanel } from '@/lib/auth/credentials-login-shared'

export type TenantAppAuthContext = {
  userId: string
  tenantId: string
  role: string
}

/**
 * Autenticação Bearer para app do lojista (JWT emitido por /api/tenant-app/auth/login).
 */
export async function getTenantAppAuthFromRequest(
  request: NextRequest
): Promise<TenantAppAuthContext | null> {
  const raw = request.headers.get('authorization')?.trim()
  if (!raw?.toLowerCase().startsWith('bearer ')) return null
  const token = raw.slice(7).trim()
  if (!token) return null
  const secret = process.env.NEXTAUTH_SECRET
  if (!secret) return null
  const payload = verifyTenantAppJwt(token, secret)
  if (!payload) return null
  if (!canAccessTenantPanel({ role: payload.role, tenantId: payload.tid })) return null

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, tenantId: true, role: true, isActive: true },
  })
  if (!user?.isActive || user.tenantId !== payload.tid) return null
  if (!canAccessTenantPanel(user)) return null

  return { userId: user.id, tenantId: user.tenantId!, role: user.role }
}
