import { getSessionWithTenant } from '@/lib/auth/impersonation'
import type { NextRequest } from 'next/server'
import { assertPlanCapability, planCapabilityErrorResponse } from '@/lib/subscriptions/tenant-capabilities'
import type { PlanCapabilityKey } from '@/lib/subscriptions/plan-capabilities'

/** Valida capability do tenant autenticado; retorna tenantId + session ou Response 401/403. */
export async function requireTenantPlanCapability(
  request: NextRequest,
  capability: PlanCapabilityKey
): Promise<{ tenantId: string; session: NonNullable<Awaited<ReturnType<typeof getSessionWithTenant>>['session']> } | Response> {
  const { session, tenantId } = await getSessionWithTenant(request)
  if (!session?.user || !tenantId) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }
  try {
    await assertPlanCapability(tenantId, capability)
  } catch (error) {
    const res = planCapabilityErrorResponse(error)
    if (res) return res
    throw error
  }
  return { tenantId, session }
}
