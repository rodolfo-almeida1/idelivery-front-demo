import type { SubscriptionBillingCycle, SubscriptionPlan, SubscriptionTier } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  hasCapability,
  minimumTierForCapability,
  resolveCapabilitiesFromTier,
  TIER_LABELS,
  type PlanCapabilityKey,
  type ResolvedPlanCapabilities,
} from '@/lib/subscriptions/plan-capabilities'

export class PlanUpgradeRequiredError extends Error {
  readonly code = 'PLAN_UPGRADE_REQUIRED'
  readonly requiredTier: SubscriptionTier
  readonly capability: PlanCapabilityKey

  constructor(capability: PlanCapabilityKey, requiredTier: SubscriptionTier) {
    super(
      `Recurso disponível a partir do plano ${TIER_LABELS[requiredTier]}. Faça upgrade em Meu plano.`
    )
    this.name = 'PlanUpgradeRequiredError'
    this.capability = capability
    this.requiredTier = requiredTier
  }
}

export type TenantPlanContext = {
  id: string
  subscriptionTier: SubscriptionTier | null
  subscriptionBillingCycle: SubscriptionBillingCycle | null
  subscriptionPlan: SubscriptionPlan
  subscriptionEnds: Date | null
  presencialEnabled: boolean
  presencialGarcomEnabled: boolean
}

const tenantPlanSelect = {
  id: true,
  subscriptionTier: true,
  subscriptionBillingCycle: true,
  subscriptionPlan: true,
  subscriptionEnds: true,
  presencialEnabled: true,
  presencialGarcomEnabled: true,
} as const

/** Trial de novos cadastros: STARTER com FREE ativo experimenta capabilities do Crescimento. */
export function resolveEffectiveSubscriptionTier(
  tenant: Pick<TenantPlanContext, 'subscriptionTier' | 'subscriptionPlan' | 'subscriptionEnds'>
): SubscriptionTier | null {
  if (!tenant.subscriptionTier) return null
  const now = new Date()
  if (
    tenant.subscriptionTier === 'STARTER' &&
    tenant.subscriptionPlan === 'FREE' &&
    tenant.subscriptionEnds &&
    tenant.subscriptionEnds > now
  ) {
    return 'GROWTH'
  }
  return tenant.subscriptionTier
}

export async function getTenantPlanContext(tenantId: string): Promise<TenantPlanContext | null> {
  return prisma.tenant.findUnique({
    where: { id: tenantId },
    select: tenantPlanSelect,
  })
}

export async function getTenantCapabilities(tenantId: string): Promise<ResolvedPlanCapabilities> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: tenantPlanSelect,
  })
  if (!tenant) {
    return resolveCapabilitiesFromTier(null)
  }
  const effectiveTier = resolveEffectiveSubscriptionTier(tenant)
  return resolveCapabilitiesFromTier(effectiveTier, tenant.subscriptionBillingCycle)
}

export async function assertPlanCapability(
  tenantId: string,
  capability: PlanCapabilityKey
): Promise<ResolvedPlanCapabilities> {
  const caps = await getTenantCapabilities(tenantId)
  if (hasCapability(caps, capability)) return caps
  throw new PlanUpgradeRequiredError(capability, minimumTierForCapability(capability))
}

/** Presencial efetivo: capability do tier + flag manual da loja (legado). */
export function isPresencialAllowed(
  caps: ResolvedPlanCapabilities,
  tenant: Pick<TenantPlanContext, 'presencialEnabled'>
): boolean {
  if (!tenant.presencialEnabled) return false
  if (caps.isLegacyUnrestricted) return true
  return caps.presencial
}

export function isGarcomAppAllowed(
  caps: ResolvedPlanCapabilities,
  tenant: Pick<TenantPlanContext, 'presencialGarcomEnabled' | 'presencialEnabled'>
): boolean {
  if (!tenant.presencialEnabled || !tenant.presencialGarcomEnabled) return false
  if (caps.isLegacyUnrestricted) return true
  return caps.garcomApp
}

export function planCapabilityErrorResponse(error: unknown): Response | null {
  if (!(error instanceof PlanUpgradeRequiredError)) return null
  return Response.json(
    {
      error: error.message,
      code: error.code,
      requiredTier: error.requiredTier,
      requiredTierLabel: TIER_LABELS[error.requiredTier],
      capability: error.capability,
    },
    { status: 403 }
  )
}
