'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Bot, CheckCircle2, Copy, Instagram, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'

type InstagramConfig = {
  enabled: boolean
  appId: string
  appSecretMasked: string
  verifyTokenMasked: string
  accessTokenMasked: string
  pageId: string
  instagramBusinessAccountId: string
  webhookUrl: string
  status: string
  hasAppSecret: boolean
  hasVerifyToken: boolean
  hasAccessToken: boolean
  envOverrides: Record<string, boolean>
  recentLeads?: Array<{
    id: string
    instagramUserId: string
    username?: string | null
    displayName?: string | null
    storeName?: string | null
    phone?: string | null
    status: string
    leadTier: string
    score: number
    summary?: string | null
    lastContactAt?: string | null
    conversations?: Array<{ status: string; lastMessageText?: string | null; lastMessageAt: string }>
  }>
}

const emptyConfig: InstagramConfig = {
  enabled: false,
  appId: '',
  appSecretMasked: '',
  verifyTokenMasked: '',
  accessTokenMasked: '',
  pageId: '',
  instagramBusinessAccountId: '',
  webhookUrl: '',
  status: 'DISCONNECTED',
  hasAppSecret: false,
  hasVerifyToken: false,
  hasAccessToken: false,
  envOverrides: {},
  recentLeads: [],
}

export default function AdminInstagramIntegrationPage() {
  const [config, setConfig] = useState<InstagramConfig>(emptyConfig)
  const [secrets, setSecrets] = useState({ appSecret: '', verifyToken: '', accessToken: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const statusTone = useMemo(() => {
    if (config.status === 'CONNECTED') return 'text-green-700 bg-green-50 border-green-200'
    if (config.status === 'FAILED') return 'text-red-700 bg-red-50 border-red-200'
    if (config.enabled) return 'text-blue-700 bg-blue-50 border-blue-200'
    return 'text-slate-600 bg-slate-50 border-slate-200'
  }, [config.enabled, config.status])

  async function loadConfig() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/integrations/meta-instagram', { cache: 'no-store' })
      if (!res.ok) throw new Error('Falha ao carregar integração Instagram')
      setConfig(await res.json())
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar configuração')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadConfig()
  }, [])

  async function saveConfig() {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const res = await fetch('/api/admin/integrations/meta-instagram', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: config.enabled,
          appId: config.appId,
          pageId: config.pageId,
          instagramBusinessAccountId: config.instagramBusinessAccountId,
          webhookUrl: config.webhookUrl,
          ...secrets,
        }),
      })
      if (!res.ok) throw new Error('Falha ao salvar integração')
      setMessage('Configuração salva.')
      setSecrets({ appSecret: '', verifyToken: '', accessToken: '' })
      await loadConfig()
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar integração')
    } finally {
      setSaving(false)
    }
  }

  async function testConfig() {
    setTesting(true)
    setError(null)
    setMessage(null)
    try {
      const res = await fetch('/api/admin/integrations/meta-instagram', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.ok) throw new Error(data.error || 'Teste falhou')
      setMessage(`Conexão validada com a Meta${data.profile?.name ? `: ${data.profile.name}` : ''}.`)
      await loadConfig()
    } catch (err: any) {
      setError(err?.message || 'Erro ao testar integração')
      await loadConfig()
    } finally {
      setTesting(false)
    }
  }

  async function copyWebhookUrl() {
    if (!config.webhookUrl) return
    await navigator.clipboard?.writeText(config.webhookUrl)
    setMessage('URL do webhook copiada.')
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" />
        <p className="mt-3 text-sm text-slate-500">Carregando Instagram IA...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-6 dark:border-slate-800">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-2xl bg-pink-50 p-3 text-pink-600 dark:bg-pink-950/30">
                <Instagram className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Instagram IA comercial</h2>
                <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
                  Receba Directs do Instagram oficial do iDelivery, qualifique leads automaticamente e responda com IA.
                  A estrutura já fica pronta para liberar contas por lojista depois.
                </p>
              </div>
            </div>
            <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${statusTone}`}>
              {config.status}
            </span>
          </div>
        </div>

        <div className="grid gap-6 p-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(event) => setConfig((current) => ({ ...current, enabled: event.target.checked }))}
                className="h-4 w-4"
              />
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">Ativar agente no Instagram</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Quando ativo, o webhook responde automaticamente mensagens recebidas.
                </span>
              </span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="App ID" value={config.appId} onChange={(value) => setConfig((c) => ({ ...c, appId: value }))} disabled={config.envOverrides.appId} />
              <Field label="Page ID" value={config.pageId} onChange={(value) => setConfig((c) => ({ ...c, pageId: value }))} disabled={config.envOverrides.pageId} />
              <Field label="Instagram Business Account ID" value={config.instagramBusinessAccountId} onChange={(value) => setConfig((c) => ({ ...c, instagramBusinessAccountId: value }))} disabled={config.envOverrides.instagramBusinessAccountId} />
              <Field label="Webhook URL" value={config.webhookUrl} onChange={(value) => setConfig((c) => ({ ...c, webhookUrl: value }))} disabled={config.envOverrides.webhookUrl} />
              <SecretField label="App Secret" masked={config.appSecretMasked} value={secrets.appSecret} onChange={(value) => setSecrets((s) => ({ ...s, appSecret: value }))} disabled={config.envOverrides.appSecret} />
              <SecretField label="Verify Token" masked={config.verifyTokenMasked} value={secrets.verifyToken} onChange={(value) => setSecrets((s) => ({ ...s, verifyToken: value }))} disabled={config.envOverrides.verifyToken} />
              <SecretField label="Access Token" masked={config.accessTokenMasked} value={secrets.accessToken} onChange={(value) => setSecrets((s) => ({ ...s, accessToken: value }))} disabled={config.envOverrides.accessToken} />
            </div>

            {message && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">{message}</p>}
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}

            <div className="flex flex-col gap-3 sm:flex-row">
              <Button onClick={saveConfig} disabled={saving} className="bg-blue-600 text-white hover:bg-blue-700">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar configuração
              </Button>
              <Button type="button" variant="outline" onClick={testConfig} disabled={testing}>
                {testing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Testar conexão
              </Button>
              <Button type="button" variant="outline" onClick={copyWebhookUrl}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar webhook
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <InfoCard icon={ShieldCheck} title="Configuração na Meta">
              Use a URL de webhook desta tela no produto Messenger/Instagram da Meta. O verify token precisa ser igual
              ao cadastrado aqui ou na variável `META_VERIFY_TOKEN`.
            </InfoCard>
            <InfoCard icon={Bot} title="Agente comercial">
              A IA qualifica o lead, responde dúvidas sobre o iDelivery, pontua interesse e marca handoff quando o lead
              pede demo, consultor ou WhatsApp.
            </InfoCard>
            <InfoCard icon={CheckCircle2} title="Prioridade de credenciais">
              Variáveis de ambiente têm prioridade sobre valores do painel. Campos travados indicam que a produção está
              usando env vars.
            </InfoCard>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Leads recentes do Instagram</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Resumo operacional para acompanhar conversas qualificadas e handoffs do agente.
        </p>
        <div className="mt-5 space-y-3">
          {(config.recentLeads || []).length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 dark:bg-slate-950">
              Nenhum lead recebido ainda.
            </p>
          ) : (
            (config.recentLeads || []).map((lead) => {
              const lastConversation = lead.conversations?.[0]
              return (
                <div key={lead.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {lead.storeName || lead.displayName || lead.username || `Instagram ${lead.instagramUserId}`}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {lead.phone ? `WhatsApp: ${lead.phone} · ` : ''}
                        Status: {lead.status} · Tier: {lead.leadTier} · Score: {lead.score}
                      </p>
                    </div>
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                      {lastConversation?.status || 'NEW'}
                    </span>
                  </div>
                  {lastConversation?.lastMessageText && (
                    <p className="mt-3 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                      {lastConversation.lastMessageText}
                    </p>
                  )}
                  {lead.summary && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                      Resumo: {lead.summary}
                    </p>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
      />
    </label>
  )
}

function SecretField({
  label,
  masked,
  value,
  onChange,
  disabled,
}: {
  label: string
  masked: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      <input
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder={masked ? `Atual: ${masked}` : 'Cole para salvar'}
        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
      />
    </label>
  )
}

function InfoCard({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  children: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{children}</p>
        </div>
      </div>
    </div>
  )
}
