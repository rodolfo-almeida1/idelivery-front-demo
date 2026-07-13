import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function ReviewsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="marketing"
      title="Avaliações"
      description="Gestão de avaliações e follow-up no WhatsApp estão no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
