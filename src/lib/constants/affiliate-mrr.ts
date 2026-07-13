import { SubscriptionPlan } from '@prisma/client'
import { PLATFORM_PLAN_MONTHLY_BRL } from '@/lib/constants/platform-plan-mrr'

/** Alias para UI do afiliado — mesmos valores da tabela comercial da plataforma. */
export const ESTIMATED_PLAN_MRR_BRL = PLATFORM_PLAN_MONTHLY_BRL

export function estimatedMrrForPlan(plan: SubscriptionPlan): number {
  return PLATFORM_PLAN_MONTHLY_BRL[plan] ?? 0
}
