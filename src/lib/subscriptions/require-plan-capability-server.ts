import {
  assertPlanCapability,
  PlanUpgradeRequiredError,
} from '@/lib/subscriptions/tenant-capabilities'
import type { PlanCapabilityKey } from '@/lib/subscriptions/plan-capabilities'

/** Valida capability em server actions (sem NextRequest). */
export async function requirePlanCapabilityForTenant(
  tenantId: string,
  capability: PlanCapabilityKey
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await assertPlanCapability(tenantId, capability)
    return { ok: true }
  } catch (error) {
    if (error instanceof PlanUpgradeRequiredError) {
      return { ok: false, error: error.message }
    }
    throw error
  }
}
