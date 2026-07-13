import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function AtendimentoInformacoesLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="whatsappFullAgent"
      title="Informações do agente"
      description="Memória e frases personalizadas do agente IA estão no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
