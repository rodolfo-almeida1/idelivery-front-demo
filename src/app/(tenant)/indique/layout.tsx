import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function IndiqueLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="marketing"
      title="Indique e Ganhe"
      description="Programa de indicação está no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
