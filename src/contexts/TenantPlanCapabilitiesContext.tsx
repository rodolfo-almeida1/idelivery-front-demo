'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { SubscriptionBillingCycle, SubscriptionTier } from '@prisma/client'
import {
  DEFAULT_CLIENT_PLAN_CAPABILITIES,
  TIER_LABELS,
  type ClientPlanCapabilities,
} from '@/lib/subscriptions/plan-capabilities'

export type TenantPlanCapabilitiesValue = ClientPlanCapabilities

const TenantPlanCapabilitiesContext = createContext<TenantPlanCapabilitiesValue | null>(null)

export function TenantPlanCapabilitiesProvider({
  value,
  children,
}: {
  value: TenantPlanCapabilitiesValue
  children: ReactNode
}) {
  return (
    <TenantPlanCapabilitiesContext.Provider value={value}>
      {children}
    </TenantPlanCapabilitiesContext.Provider>
  )
}

export function useTenantPlanCapabilities(): TenantPlanCapabilitiesValue {
  const ctx = useContext(TenantPlanCapabilitiesContext)
  if (!ctx) {
    return DEFAULT_CLIENT_PLAN_CAPABILITIES
  }
  return ctx
}

export function requiredTierLabel(tier: SubscriptionTier): string {
  return TIER_LABELS[tier]
}
