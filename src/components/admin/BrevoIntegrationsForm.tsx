'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { updatePlatformBrevoIntegrations } from '@/server/actions/admin'

type Props = {
  initial: {
    senderEmail: string
    senderName: string
    hasApiKeyDb: boolean
    hasApiKeyEnv: boolean
    apiKeyMasked: string | null
    hasSenderEnv: boolean
  }
}

export function BrevoIntegrationsForm({ initial }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [senderEmail, setSenderEmail] = useState(initial.senderEmail)
  const [senderName, setSenderName] = useState(initial.senderName)
  const [apiKey, setApiKey] = useState('')

  const handleSave = async () => {
    setLoading(true)
    try {
      const result = await updatePlatformBrevoIntegrations({
        senderEmail,
        senderName,
        apiKey: apiKey.trim() || undefined,
      })
      if (result.success) {
        toast.success('Integração Brevo salva.')
        setApiKey('')
        router.refresh()
      } else {
        toast.error(result.error || 'Erro ao salvar')
      }
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  const handleClearKey = async () => {
    if (!initial.hasApiKeyDb) {
      toast.message('Não há chave salva no painel para remover.')
      return
    }
    if (!confirm('Remover a chave API salva no banco? O env BREVO_API_KEY continuará valendo se estiver definido.')) {
      return
    }
    setLoading(true)
    try {
      const result = await updatePlatformBrevoIntegrations({
        senderEmail,
        senderName,
        clearApiKey: true,
      })
      if (result.success) {
        toast.success('Chave removida do painel.')
        router.refresh()
      } else {
        toast.error(result.error || 'Erro ao remover')
      }
    } catch {
      toast.error('Erro de conexão')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Variável <code className="text-[11px]">BREVO_API_KEY</code> no servidor tem prioridade sobre a chave salva aqui.
        Remetente: <code className="text-[11px]">BREVO_SENDER_EMAIL</code> / <code className="text-[11px]">EMAIL_FROM</code>{' '}
        têm prioridade sobre os campos abaixo.
      </p>

      {initial.apiKeyMasked ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Chave API no painel (mascarada)</p>
          <p className="font-mono text-sm text-slate-900 dark:text-slate-100 break-all">{initial.apiKeyMasked}</p>
        </div>
      ) : null}

      <div className="space-y-2">
        <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nova chave API (Brevo)</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          autoComplete="new-password"
          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono text-sm"
          placeholder={
            initial.hasApiKeyDb || initial.hasApiKeyEnv
              ? 'Deixe em branco para manter · digite para substituir (painel)'
              : 'Cole a chave xkeysib-...'
          }
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">E-mail remetente</label>
          <input
            type="email"
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            autoComplete="off"
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            placeholder={initial.hasSenderEnv ? 'Opcional (env tem prioridade)' : 'contato@seudominio.com'}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Nome do remetente</label>
          <input
            type="text"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            autoComplete="off"
            className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
            placeholder="iDelivery"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar
        </button>
        {initial.hasApiKeyDb ? (
          <button
            type="button"
            onClick={handleClearKey}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Remover chave do painel
          </button>
        ) : null}
      </div>
    </div>
  )
}
