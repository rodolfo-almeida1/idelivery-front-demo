import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function AtendimentoBloqueioLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="whatsappFullAgent"
      title="Lista de bloqueio"
      description="Bloqueio de contatos no agente IA está no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
