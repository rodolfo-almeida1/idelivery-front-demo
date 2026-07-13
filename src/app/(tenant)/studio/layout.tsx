import { PlanGate } from '@/components/tenant/PlanGate'

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <PlanGate
      feature="studioAi"
      title="Studio AI"
      description="Criação de artes e conteúdo com IA está disponível no plano Master."
    >
      {children}
    </PlanGate>
  )
}
