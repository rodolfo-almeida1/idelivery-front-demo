import type { SubscriptionBillingCycle, SubscriptionTier } from '@prisma/client'

export type PlanCapabilityKey =
  | 'marketing'
  | 'integrationsMarketplace'
  | 'integrationsPayments'
  | 'presencial'
  | 'garcomApp'
  | 'studioAi'
  | 'reviewsWhatsappFollowUp'
  | 'whatsappRecovery'
  | 'whatsappFullAgent'

export type WhatsAppPlanMode = 'status_only' | 'full_agent'

export type ResolvedPlanCapabilities = {
  tier: SubscriptionTier | null
  billingCycle: SubscriptionBillingCycle | null
  /** Loja legada (tier null) — sem bloqueio por pacote. */
  isLegacyUnrestricted: boolean
  label: string
  whatsappMode: WhatsAppPlanMode
  marketing: boolean
  integrationsMarketplace: boolean
  integrationsPayments: boolean
  presencial: boolean
  garcomApp: boolean
  studioAi: boolean
  reviewsWhatsappFollowUp: boolean
  whatsappRecovery: boolean
  whatsappFullAgent: boolean
}

export const TIER_LABELS: Record<SubscriptionTier, string> = {
  STARTER: 'Básico',
  GROWTH: 'Crescimento',
  MASTER: 'Master',
}

export const BILLING_CYCLE_LABELS: Record<SubscriptionBillingCycle, string> = {
  MONTHLY: 'Mensal',
  QUARTERLY: 'Trimestral',
  ANNUAL: 'Anual',
}

export const TIER_MONTHLY_PRICE_BRL: Record<SubscriptionTier, number> = {
  STARTER: 69.99,
  GROWTH: 129.99,
  MASTER: 199.99,
}

const CYCLE_MULTIPLIER: Record<SubscriptionBillingCycle, { months: number; discount: number }> = {
  MONTHLY: { months: 1, discount: 0 },
  QUARTERLY: { months: 3, discount: 0.1 },
  ANNUAL: { months: 12, discount: 0.2 },
}

const TIER_CAPABILITIES: Record<
  SubscriptionTier,
  Omit<ResolvedPlanCapabilities, 'tier' | 'billingCycle' | 'isLegacyUnrestricted' | 'label'>
> = {
  STARTER: {
    whatsappMode: 'status_only',
    marketing: false,
    integrationsMarketplace: false,
    integrationsPayments: true,
    presencial: false,
    garcomApp: false,
    studioAi: false,
    reviewsWhatsappFollowUp: false,
    whatsappRecovery: false,
    whatsappFullAgent: false,
  },
  GROWTH: {
    whatsappMode: 'full_agent',
    marketing: true,
    integrationsMarketplace: true,
    integrationsPayments: true,
    presencial: false,
    garcomApp: false,
    studioAi: false,
    reviewsWhatsappFollowUp: true,
    whatsappRecovery: true,
    whatsappFullAgent: true,
  },
  MASTER: {
    whatsappMode: 'full_agent',
    marketing: true,
    integrationsMarketplace: true,
    integrationsPayments: true,
    presencial: true,
    garcomApp: true,
    studioAi: true,
    reviewsWhatsappFollowUp: true,
    whatsappRecovery: true,
    whatsappFullAgent: true,
  },
}

/** Capabilities para lojas legadas (subscriptionTier null). */
export const LEGACY_UNRESTRICTED_CAPABILITIES: Omit<
  ResolvedPlanCapabilities,
  'tier' | 'billingCycle' | 'isLegacyUnrestricted' | 'label'
> = {
  whatsappMode: 'full_agent',
  marketing: true,
  integrationsMarketplace: true,
  integrationsPayments: true,
  presencial: true,
  garcomApp: true,
  studioAi: true,
  reviewsWhatsappFollowUp: true,
  whatsappRecovery: true,
  whatsappFullAgent: true,
}

export function resolveCapabilitiesFromTier(
  tier: SubscriptionTier | null | undefined,
  billingCycle?: SubscriptionBillingCycle | null
): ResolvedPlanCapabilities {
  if (!tier) {
    return {
      tier: null,
      billingCycle: billingCycle ?? null,
      isLegacyUnrestricted: true,
      label: 'Legado',
      ...LEGACY_UNRESTRICTED_CAPABILITIES,
    }
  }

  const base = TIER_CAPABILITIES[tier]
  if (!base) {
    return resolveCapabilitiesFromTier(null, billingCycle)
  }
  return {
    tier,
    billingCycle: billingCycle ?? null,
    isLegacyUnrestricted: false,
    label: TIER_LABELS[tier],
    ...base,
  }
}

export function priceForTierAndCycle(
  tier: SubscriptionTier,
  cycle: SubscriptionBillingCycle
): number {
  const monthly = TIER_MONTHLY_PRICE_BRL[tier]
  const { months, discount } = CYCLE_MULTIPLIER[cycle]
  const gross = monthly * months
  return Math.round(gross * (1 - discount) * 100) / 100
}

export function minimumTierForCapability(key: PlanCapabilityKey): SubscriptionTier {
  const order: SubscriptionTier[] = ['STARTER', 'GROWTH', 'MASTER']
  for (const tier of order) {
    const caps = TIER_CAPABILITIES[tier]
    if (key === 'whatsappFullAgent') {
      if (caps.whatsappFullAgent) return tier
    } else if (caps[key]) {
      return tier
    }
  }
  return 'MASTER'
}

export function tierRank(tier: SubscriptionTier): number {
  return tier === 'STARTER' ? 1 : tier === 'GROWTH' ? 2 : 3
}

export function hasCapability(
  caps: ResolvedPlanCapabilities,
  key: PlanCapabilityKey
): boolean {
  if (caps.isLegacyUnrestricted) return true
  if (key === 'whatsappFullAgent') return caps.whatsappFullAgent
  return Boolean(caps[key])
}

/** Payload serializável para o painel do tenant (sem importar módulo `use client`). */
export type ClientPlanCapabilities = {
  tier: SubscriptionTier | null
  billingCycle: SubscriptionBillingCycle | null
  isLegacyUnrestricted: boolean
  label: string
  marketing: boolean
  integrationsMarketplace: boolean
  studioAi: boolean
  presencial: boolean
  garcomApp: boolean
  whatsappFullAgent: boolean
}

export function toClientPlanCapabilities(caps: ResolvedPlanCapabilities): ClientPlanCapabilities {
  return {
    tier: caps.tier,
    billingCycle: caps.billingCycle,
    isLegacyUnrestricted: caps.isLegacyUnrestricted,
    label: caps.label,
    marketing: caps.marketing,
    integrationsMarketplace: caps.integrationsMarketplace,
    studioAi: caps.studioAi,
    presencial: caps.presencial,
    garcomApp: caps.garcomApp,
    whatsappFullAgent: caps.whatsappFullAgent,
  }
}

/** Fallback restritivo quando o contexto do plano não está disponível. */
export const DEFAULT_CLIENT_PLAN_CAPABILITIES: ClientPlanCapabilities =
  toClientPlanCapabilities(resolveCapabilitiesFromTier('STARTER'))
