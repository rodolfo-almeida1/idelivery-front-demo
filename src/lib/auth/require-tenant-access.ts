import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { loadTenantAccessForUser, type TenantAccessContext } from '@/lib/auth/load-tenant-access'
import { hasTenantScope, type TenantScope } from '@/lib/auth/tenant-permissions'

export async function requireTenantAccess(
  request: NextRequest,
  scope?: TenantScope | TenantScope[]
): Promise<
  | { ok: true; access: TenantAccessContext; session: NonNullable<Awaited<ReturnType<typeof getSessionWithTenant>>['session']> }
  | { ok: false; response: NextResponse }
> {
  const { session, tenantId } = await getSessionWithTenant(request)
  if (!session?.user?.id || !tenantId) {
    return { ok: false, response: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }
  }

  const access = await loadTenantAccessForUser(
    session.user.id,
    tenantId,
    session.user.role ?? 'TENANT_STAFF',
    // @ts-expect-error impersonation flag on session
    session.user.isImpersonated === true
  )

  if (scope && !hasTenantScope(access.scopes, scope)) {
    return { ok: false, response: NextResponse.json({ error: 'Sem permissão' }, { status: 403 }) }
  }

  return { ok: true, access, session }
}

export async function requireTenantOwner(
  request: NextRequest
): Promise<
  | { ok: true; tenantId: string; userId: string }
  | { ok: false; response: NextResponse }
> {
  const { session, tenantId } = await getSessionWithTenant(request)
  if (!session?.user?.id || !tenantId) {
    return { ok: false, response: NextResponse.json({ error: 'Não autorizado' }, { status: 401 }) }
  }
  if (session.user.role !== 'TENANT_OWNER') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Somente o dono da loja pode fazer isso' }, { status: 403 }),
    }
  }
  return { ok: true, tenantId, userId: session.user.id }
}
