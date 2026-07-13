'use client'

import { Suspense } from 'react'
import { SimpleStoreOnboardingWizard } from '@/components/onboarding/SimpleStoreOnboardingWizard'

function OnboardingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#05080f] text-sm text-zinc-500">
      Carregando...
    </div>
  )
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <SimpleStoreOnboardingWizard />
    </Suspense>
  )
}
