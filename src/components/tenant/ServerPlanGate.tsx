import { redirect } from 'next/navigation'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { getTenantCapabilities } from '@/lib/subscriptions/tenant-capabilities'
import {
  hasCapability,
  minimumTierForCapability,
  type PlanCapabilityKey,
} from '@/lib/subscriptions/plan-capabilities'
import { PlanUpgradePrompt } from '@/components/tenant/PlanUpgradePrompt'

type Props = {
  feature: PlanCapabilityKey
  title: string
  description: string
  children: React.ReactNode
}

export async function ServerPlanGate({ feature, title, description, children }: Props) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const caps = await getTenantCapabilities(tenantId)
  if (hasCapability(caps, feature)) {
    return <>{children}</>
  }

  const requiredTier = minimumTierForCapability(feature)
  return <PlanUpgradePrompt requiredTier={requiredTier} title={title} description={description} />
}
