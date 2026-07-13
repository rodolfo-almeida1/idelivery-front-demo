import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function AtendimentoNotificacoesLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="whatsappFullAgent"
      title="Notificações do atendimento"
      description="Alertas de handoff e inbox do agente IA estão no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
