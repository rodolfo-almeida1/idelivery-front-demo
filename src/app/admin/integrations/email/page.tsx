import { Mail } from 'lucide-react'
import { BrevoIntegrationsForm } from '@/components/admin/BrevoIntegrationsForm'
import { getPlatformBrevoIntegrationsForAdmin } from '@/server/actions/admin'
import { IntegrationStatusBadge } from '@/app/admin/integrations/_components/integration-status-badge'

export default async function AdminIntegrationsEmailPage() {
  const brevo = await getPlatformBrevoIntegrationsForAdmin()
  const b = brevo.success ? brevo.data : null

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <Mail className="h-5 w-5 text-violet-600" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Brevo — e-mail transacional (plataforma)</h2>
      </div>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap gap-2">
          {IntegrationStatusBadge(Boolean(b?.effectiveApiConfigured), 'Chave API disponível', 'Chave API ausente')}
          {IntegrationStatusBadge(
            Boolean(b?.effectiveSenderConfigured),
            'Remetente configurado',
            'Remetente ausente'
          )}
          {IntegrationStatusBadge(
            Boolean(b?.effectiveFullyConfigured),
            'Pronto para enviar',
            'Incompleto (chave ou remetente)'
          )}
        </div>
        {b ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Origem da chave: {b.hasApiKeyEnv ? 'env ' : ''}
            {b.hasApiKeyDb ? 'painel ' : ''}
            {!b.hasApiKeyEnv && !b.hasApiKeyDb ? 'nenhuma' : ''}
            · Remetente: {b.hasSenderEnv ? 'env ' : ''}
            {Boolean(b.senderEmail?.trim()) ? 'painel ' : ''}
            {!b.hasSenderEnv && !b.senderEmail?.trim() ? 'nenhum' : ''}
          </p>
        ) : null}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-sm text-slate-700 dark:text-slate-300">
          <p className="font-semibold mb-1">Uso</p>
          <p>
            Códigos de verificação na landing (cadastro por e-mail), recuperação de senha e outros e-mails transacionais
            usam esta integração quando não houver variáveis de ambiente equivalentes.
          </p>
        </div>
        {b ? (
          <BrevoIntegrationsForm
            initial={{
              senderEmail: b.senderEmail,
              senderName: b.senderName,
              hasApiKeyDb: b.hasApiKeyDb,
              hasApiKeyEnv: b.hasApiKeyEnv,
              apiKeyMasked: b.apiKeyMasked,
              hasSenderEnv: b.hasSenderEnv,
            }}
          />
        ) : (
          <p className="text-sm text-red-600">Não foi possível carregar a integração Brevo.</p>
        )}
      </div>
    </div>
  )
}
