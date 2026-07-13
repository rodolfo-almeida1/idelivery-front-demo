'use client'

import { PlanGate } from '@/components/tenant/PlanGate'

export function IntegrationsPlanWrapper({ children }: { children: React.ReactNode }) {
  return (
    <PlanGate
      feature="integrationsMarketplace"
      title="Integrações de marketplaces"
      description="iFood, Quero Delivery e integrações externas estão no plano Crescimento ou superior."
    >
      {children}
    </PlanGate>
  )
}
