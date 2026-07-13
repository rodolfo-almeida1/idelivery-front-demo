import type { SubscriptionBillingCycle as PrismaBillingCycle, SubscriptionTier } from '@prisma/client'
import {
  BILLING_CYCLE_LABELS,
  priceForTierAndCycle,
  TIER_LABELS,
  TIER_MONTHLY_PRICE_BRL,
} from '@/lib/subscriptions/plan-capabilities'

export type PublicBillingCycle = 'monthly' | 'quarterly' | 'annual'

const CYCLE_TO_PRISMA: Record<PublicBillingCycle, PrismaBillingCycle> = {
  monthly: 'MONTHLY',
  quarterly: 'QUARTERLY',
  annual: 'ANNUAL',
}

export const PUBLIC_BILLING_CYCLE_LABELS: Record<PublicBillingCycle, string> = {
  monthly: BILLING_CYCLE_LABELS.MONTHLY,
  quarterly: BILLING_CYCLE_LABELS.QUARTERLY,
  annual: BILLING_CYCLE_LABELS.ANNUAL,
}

export const CYCLE_DISCOUNT_PERCENT: Record<PublicBillingCycle, number> = {
  monthly: 0,
  quarterly: 10,
  annual: 20,
}

export function normalizePublicBillingCycle(value: unknown): PublicBillingCycle | null {
  if (value === 'monthly' || value === 'quarterly' || value === 'annual') return value
  return null
}

export function normalizeSubscriptionTier(value: unknown): SubscriptionTier | null {
  if (value === 'STARTER' || value === 'GROWTH' || value === 'MASTER') return value
  return null
}

export function tierChargeBrl(tier: SubscriptionTier, cycle: PublicBillingCycle): number {
  return priceForTierAndCycle(tier, CYCLE_TO_PRISMA[cycle])
}

export function formatPriceBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function tierMonthlyReferenceBrl(tier: SubscriptionTier): number {
  return TIER_MONTHLY_PRICE_BRL[tier]
}

export type TierPriceDisplay = {
  /** Valor em destaque (mensal efetivo ou preço mensal). */
  main: string
  /** Cobrança do período — ex.: "R$ 188,73 a cada 3 meses". */
  sub: string | null
}

export function tierPriceDisplay(tier: SubscriptionTier, cycle: PublicBillingCycle): TierPriceDisplay {
  const total = tierChargeBrl(tier, cycle)
  if (cycle === 'monthly') {
    return { main: formatPriceBrl(total), sub: null }
  }
  const months = cycle === 'quarterly' ? 3 : 12
  const perMonth = Math.round((total / months) * 100) / 100
  return {
    main: formatPriceBrl(perMonth),
    sub:
      cycle === 'quarterly'
        ? `${formatPriceBrl(total)} a cada 3 meses`
        : `${formatPriceBrl(total)}/ano`,
  }
}

/** Rótulo compacto (checkout, resumos). */
export function cycleChargeLabel(tier: SubscriptionTier, cycle: PublicBillingCycle): string {
  const { main, sub } = tierPriceDisplay(tier, cycle)
  return sub ? `${main}/mês · ${sub}` : `${main}/mês`
}

export function subscriptionCheckoutTitle(tier: SubscriptionTier, cycle: PublicBillingCycle): string {
  return `iDelivery ${TIER_LABELS[tier]} — ${PUBLIC_BILLING_CYCLE_LABELS[cycle]}`
}

/** @deprecated Mantido só para imports legados — use tierChargeBrl. */
export const SUBSCRIPTION_CYCLE_CHARGE_BRL = {
  monthly: tierChargeBrl('GROWTH', 'monthly'),
  quarterly: tierChargeBrl('GROWTH', 'quarterly'),
  annual: tierChargeBrl('GROWTH', 'annual'),
} as const

/** @deprecated Mantido só para imports legados — use tierChargeBrl. */
export const SUBSCRIPTION_FIRST_CHARGE_BRL = SUBSCRIPTION_CYCLE_CHARGE_BRL

export type SubscriptionBillingCycle = PublicBillingCycle
