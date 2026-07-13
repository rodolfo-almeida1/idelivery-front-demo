import { NextRequest } from 'next/server'
import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'
import { authOptions } from './options'
import { cookies } from 'next/headers'
import type { Session } from 'next-auth'

const COOKIE_NAME = 'admin_impersonating_tenant_id'

/**
 * Para API routes: obtém sessão + tenantId efetivo (inclui impersonação do SuperAdmin)
 */
export async function getSessionWithTenant(request: NextRequest): Promise<{
  session: Session | null
  tenantId: string | null
}> {
  const session = (await getServerSession(authOptions)) as Session | null
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  const impersonationTenant = request.cookies.get(COOKIE_NAME)?.value ?? null
  const effectiveRole = session?.user?.role ?? (token?.role as string | undefined) ?? null

  // Modo suporte: cookie de impersonação deve prevalecer sobre tenantId da sessão
  // (evita salvar WhatsApp/config na loja do admin em vez da loja visualizada).
  if (effectiveRole === 'SUPER_ADMIN' && impersonationTenant) {
    return { session, tenantId: impersonationTenant }
  }

  const tenantId = session?.user?.tenantId ?? (token?.tenantId as string | null) ?? null
  return { session, tenantId }
}

/**
 * Para layouts/pages (server components): obtém tenantId efetivo
 */
export async function getEffectiveTenantIdForLayout(): Promise<string | null> {
  const session = await getServerSession(authOptions)
  const store = await cookies()
  const impersonationTenant = store.get(COOKIE_NAME)?.value ?? null

  if (session?.user?.role === 'SUPER_ADMIN' && impersonationTenant) return impersonationTenant
  if (session?.user?.tenantId) return session.user.tenantId
  return null
}

/**
 * Para server actions: obtém sessão + tenantId efetivo (usa cookies, sem request)
 */
export async function getSessionWithEffectiveTenant(): Promise<{
  session: Session | null
  tenantId: string | null
}> {
  const session = (await getServerSession(authOptions)) as Session | null
  const store = await cookies()
  const impersonationTenant = store.get(COOKIE_NAME)?.value ?? null

  if (session?.user?.role === 'SUPER_ADMIN' && impersonationTenant) {
    return { session, tenantId: impersonationTenant }
  }

  const tenantId = session?.user?.tenantId ?? null
  return { session, tenantId }
}

/**
 * Para layouts: verifica se pode acessar área tenant
 */
export async function canAccessTenantArea(): Promise<{ allowed: boolean; tenantId: string | null }> {
  const session = await getServerSession(authOptions)
  const store = await cookies()
  const impersonationTenant = store.get(COOKIE_NAME)?.value ?? null

  if (!session?.user) return { allowed: false, tenantId: null }
  if (session.user.role === 'SUPER_ADMIN' && impersonationTenant) {
    return { allowed: true, tenantId: impersonationTenant }
  }
  if (session.user.tenantId) return { allowed: true, tenantId: session.user.tenantId }
  return { allowed: false, tenantId: null }
}
