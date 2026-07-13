'use client'

import { useTenantPlanCapabilities } from '@/contexts/TenantPlanCapabilitiesContext'
import {
  hasCapability,
  minimumTierForCapability,
  resolveCapabilitiesFromTier,
  type PlanCapabilityKey,
} from '@/lib/subscriptions/plan-capabilities'
import { PlanUpgradePrompt } from '@/components/tenant/PlanUpgradePrompt'

type Props = {
  feature: PlanCapabilityKey
  title: string
  description: string
  children: React.ReactNode
}

export function PlanGate({ feature, title, description, children }: Props) {
  const plan = useTenantPlanCapabilities()
  const caps = resolveCapabilitiesFromTier(plan.tier, plan.billingCycle)
  if (hasCapability(caps, feature)) {
    return <>{children}</>
  }

  return (
    <PlanUpgradePrompt
      requiredTier={minimumTierForCapability(feature)}
      title={title}
      description={description}
    />
  )
}
