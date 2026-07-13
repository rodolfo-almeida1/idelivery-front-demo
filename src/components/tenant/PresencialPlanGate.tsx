import { PlanUpgradePrompt } from '@/components/tenant/PlanUpgradePrompt'

export function PresencialPlanGate() {
  return (
    <PlanUpgradePrompt
      requiredTier="MASTER"
      title="Modo presencial"
      description="Mesas, comandas, caixa e app garçom estão disponíveis no plano Master."
    />
  )
}
