import { KeyRound } from 'lucide-react'
import { IntegrationsSubNav } from '@/app/admin/integrations/_components/integrations-sub-nav'

export default function AdminIntegrationsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Integrações</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1 max-w-3xl">
          Configuração central da plataforma: gateway de recebimentos, WhatsApp e e-mail transacional. Use os atalhos
          abaixo — a navegação troca só o conteúdo desta área.
        </p>
      </div>

      <IntegrationsSubNav />

      <div className="min-h-[12rem]">{children}</div>

      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2">
        <KeyRound className="h-4 w-4 mt-0.5 shrink-0" />
        <p>
          Credenciais sensíveis podem ficar no painel (banco de dados) ou nas variáveis de ambiente do servidor. O
          ambiente tem prioridade para facilitar rotação sem editar o painel.
        </p>
      </div>
    </div>
  )
}
