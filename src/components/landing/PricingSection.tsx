'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { SignupForm } from './SignupForm'
import type { PlanOfferId, PublicBillingCycle } from '@/lib/constants/landing-pricing'
import { SubscriptionTierPricingCards } from '@/components/subscriptions/SubscriptionTierPricingCards'

export function PricingSection() {
  const searchParams = useSearchParams()
  const referralRef = searchParams.get('ref')
  const [billingCycle, setBillingCycle] = useState<PublicBillingCycle>('monthly')
  const [selectedPlan, setSelectedPlan] = useState<PlanOfferId | null>(null)

  return (
    <section id="planos" className="relative scroll-mt-24 overflow-hidden border-t border-zinc-800/80 bg-zinc-950 py-24">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-0 right-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <div className="mb-16 text-center">
          <div className="mb-6 inline-block rounded-full bg-gradient-to-r from-blue-500 to-blue-500 px-6 py-3 text-sm font-bold text-white shadow-lg">
            🎁 Teste grátis por 7 dias no Crescimento
          </div>
          <h2 className="mb-6 text-5xl font-black text-white md:text-6xl">
            Escolha seu{' '}
            <span className="bg-gradient-to-r from-blue-400 to-blue-400 bg-clip-text text-transparent">
              pacote
            </span>
          </h2>
          <p className="mx-auto max-w-3xl text-xl font-medium leading-relaxed text-gray-400 md:text-2xl">
            Básico, Crescimento ou Master — mensal, trimestral (−10%) ou anual (−20%). Comece grátis e
            ative quando fizer sentido.
          </p>
        </div>

        <SubscriptionTierPricingCards
          variant="landing"
          billingCycle={billingCycle}
          onBillingCycleChange={setBillingCycle}
          onSelectPlan={setSelectedPlan}
        />

        <div className="mt-16 text-center">
          <p className="text-sm font-medium text-gray-500">
            Precisa de uma solução personalizada para grandes redes?{' '}
            <a
              href="https://wa.me/5587991597808"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-blue-400 hover:underline"
            >
              Fale com nosso time comercial
            </a>
            .
          </p>
        </div>

        {selectedPlan && (
          <SignupForm
            variant="plan"
            initialPlan={selectedPlan}
            referralCodeFromUrl={referralRef}
            onClose={() => setSelectedPlan(null)}
          />
        )}
      </div>
    </section>
  )
}
