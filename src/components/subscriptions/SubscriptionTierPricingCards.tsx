'use client'

import { BadgeCheck, Rocket } from 'lucide-react'
import type { SubscriptionBillingCycle, SubscriptionTier } from '@prisma/client'
import { Button } from '@/components/ui/button'
import {
  CYCLE_DISCOUNT_PERCENT,
  PUBLIC_BILLING_CYCLE_LABELS,
  type PublicBillingCycle,
} from '@/lib/constants/subscription-pricing'
import {
  listPlanOffersForCycle,
  TIER_CATALOG,
  type PlanOfferId,
} from '@/lib/constants/landing-pricing'
import { TIER_LABELS } from '@/lib/subscriptions/plan-capabilities'

const PRISMA_TO_PUBLIC: Record<SubscriptionBillingCycle, PublicBillingCycle> = {
  MONTHLY: 'monthly',
  QUARTERLY: 'quarterly',
  ANNUAL: 'annual',
}

type Props = {
  billingCycle: PublicBillingCycle
  onBillingCycleChange: (cycle: PublicBillingCycle) => void
  onSelectPlan: (offerId: PlanOfferId) => void
  currentTier?: SubscriptionTier | null
  currentBillingCycle?: SubscriptionBillingCycle | null
  selectingOfferId?: PlanOfferId | null
  disabled?: boolean
  variant?: 'landing' | 'panel'
}

export function SubscriptionTierPricingCards({
  billingCycle,
  onBillingCycleChange,
  onSelectPlan,
  currentTier = null,
  currentBillingCycle = null,
  selectingOfferId = null,
  disabled = false,
  variant = 'panel',
}: Props) {
  const offers = listPlanOffersForCycle(billingCycle)
  const isLanding = variant === 'landing'

  const cardShell = (highlighted: boolean) =>
    isLanding
      ? `relative flex h-full min-h-0 flex-col rounded-3xl border bg-gray-800 p-8 shadow-2xl ${
          highlighted ? 'border-blue-500/60' : 'border-gray-700'
        }`
      : `rounded-2xl border p-5 shadow-lg ${
          highlighted
            ? 'border-blue-500/70 bg-gradient-to-b from-slate-800 to-slate-900'
            : 'border-slate-700 bg-slate-800/90'
        }`

  const currentPublicCycle = currentBillingCycle ? PRISMA_TO_PUBLIC[currentBillingCycle] : null

  return (
    <div className="space-y-5">
      <div
        className={`inline-flex flex-wrap gap-2 rounded-2xl border p-1 ${
          isLanding ? 'border-gray-700 bg-gray-900/80' : 'border-slate-700 bg-slate-900/70'
        }`}
      >
        {(['monthly', 'quarterly', 'annual'] as PublicBillingCycle[]).map((cycle) => {
          const active = billingCycle === cycle
          const discount = CYCLE_DISCOUNT_PERCENT[cycle]
          return (
            <button
              key={cycle}
              type="button"
              onClick={() => onBillingCycleChange(cycle)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                active
                  ? 'bg-blue-600 text-white shadow'
                  : isLanding
                    ? 'text-gray-300 hover:bg-gray-800'
                    : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {PUBLIC_BILLING_CYCLE_LABELS[cycle]}
              {discount > 0 ? ` · −${discount}%` : ''}
            </button>
          )
        })}
      </div>

      <div className={`grid grid-cols-1 gap-6 ${isLanding ? 'lg:grid-cols-3' : 'lg:grid-cols-3'}`}>
        {offers.map((offer) => {
          const catalog = TIER_CATALOG.find((t) => t.tier === offer.tier)!
          const isCurrent = currentTier === offer.tier && currentPublicCycle === offer.cycle
          const isHighlighted = Boolean(catalog.highlighted)
          return (
            <div key={offer.id} className={cardShell(isHighlighted)}>
              {catalog.badge ? (
                <div
                  className={`${
                    isLanding ? 'absolute -top-4 left-1/2 -translate-x-1/2' : 'mb-3 inline-flex'
                  } whitespace-nowrap rounded-full px-4 py-1 text-[11px] font-black uppercase tracking-wider shadow-xl sm:text-xs ${
                    isHighlighted ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-100'
                  }`}
                >
                  {catalog.badge}
                </div>
              ) : null}

              <div className={isLanding ? 'mb-6 text-center' : ''}>
                <h3 className={`font-black text-white ${isLanding ? 'text-2xl' : 'text-2xl'}`}>
                  {catalog.name}
                </h3>
                <p className={`mt-2 text-sm ${isLanding ? 'text-gray-400' : 'text-slate-300'}`}>
                  {catalog.description}
                </p>
              </div>

              <div
                className={`rounded-2xl border px-4 py-5 ${
                  isLanding
                    ? 'mb-5 border-gray-700 bg-gray-900/60'
                    : 'mt-4 border-slate-700 bg-slate-900/70'
                }`}
              >
                <p className="text-3xl font-black leading-none text-white">
                  {offer.priceMain}
                  <span
                    className={`ml-1 text-base font-semibold ${isLanding ? 'text-gray-400' : 'text-slate-400'}`}
                  >
                    /mês
                  </span>
                </p>
                {offer.priceSub ? (
                  <p className={`mt-2 text-sm ${isLanding ? 'text-gray-400' : 'text-slate-400'}`}>
                    {offer.priceSub}
                  </p>
                ) : null}
              </div>

              <ul
                className={`mb-4 space-y-1.5 text-sm ${isLanding ? 'text-gray-300' : 'text-slate-300'}`}
              >
                {catalog.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              <p className={`mb-5 text-[11px] ${isLanding ? 'text-gray-500' : 'text-slate-500'}`}>
                {catalog.trialNote}
              </p>

              <div className={isLanding ? 'mt-auto' : 'mt-4 flex flex-col gap-2'}>
                {isCurrent ? (
                  <span className="inline-flex items-center justify-center rounded-xl border border-green-500/40 bg-green-500/10 px-3 py-2 text-xs font-bold text-green-300">
                    <BadgeCheck className="mr-1.5 h-4 w-4" />
                    Plano atual
                  </span>
                ) : (
                  <Button
                    className="w-full"
                    disabled={disabled || selectingOfferId !== null}
                    onClick={() => onSelectPlan(offer.id)}
                  >
                    <Rocket className="mr-2 h-4 w-4" />
                    {offer.cta}
                  </Button>
                )}
                <p className={`text-center text-[11px] ${isLanding ? 'mt-3 text-gray-500' : 'text-slate-400'}`}>
                  7 dias grátis · Sem cartão no teste
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function tierLabel(tier: SubscriptionTier | null | undefined): string {
  if (!tier) return 'Legado'
  return TIER_LABELS[tier]
}
