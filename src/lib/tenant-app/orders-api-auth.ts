import type { NextRequest } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'

/** Sessão web (painel) ou JWT do app do lojista. */
export async function resolveTenantOrdersApiAuth(request: NextRequest): Promise<{
  ok: boolean
  tenantId: string | null
}> {
  const app = await getTenantAppAuthFromRequest(request)
  if (app) return { ok: true, tenantId: app.tenantId }
  const { session, tenantId } = await getSessionWithTenant(request)
  if (!session?.user || !tenantId) return { ok: false, tenantId: null }
  return { ok: true, tenantId }
}
