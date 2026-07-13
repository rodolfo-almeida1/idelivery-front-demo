import { SubscriptionPlan, SubscriptionTier } from '@prisma/client'
import { TIER_MONTHLY_PRICE_BRL } from '@/lib/subscriptions/plan-capabilities'

/**
 * MRR de referência para lojas legadas (subscriptionTier null).
 */
export const PLATFORM_PLAN_MONTHLY_BRL: Record<SubscriptionPlan, number> = {
  FREE: 0,
  BASIC: 69.99,
  PREMIUM: 129.99,
  ENTERPRISE: 199.99,
}

export function platformMonthlyPlanPriceBrl(plan: SubscriptionPlan): number {
  return PLATFORM_PLAN_MONTHLY_BRL[plan] ?? 0
}

export function platformTenantMonthlyMrrBrl(input: {
  subscriptionPlan: SubscriptionPlan
  subscriptionTier?: SubscriptionTier | null
}): number {
  if (input.subscriptionTier) {
    return TIER_MONTHLY_PRICE_BRL[input.subscriptionTier] ?? 0
  }
  return platformMonthlyPlanPriceBrl(input.subscriptionPlan)
}
