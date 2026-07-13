import { ServerPlanGate } from '@/components/tenant/ServerPlanGate'

export default function AtendimentoRecuperadorLayout({ children }: { children: React.ReactNode }) {
  return (
    <ServerPlanGate
      feature="whatsappRecovery"
      title="Recuperador de vendas"
      description="Recuperação automática de conversas no WhatsApp está no plano Crescimento ou superior."
    >
      {children}
    </ServerPlanGate>
  )
}
