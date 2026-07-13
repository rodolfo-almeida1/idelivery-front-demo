'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'

type MetaConfig = {
  enabled: boolean
  appId: string
  adAccountId: string
  pixelId: string
  accessTokenMasked: string
  hasAccessToken: boolean
  lastUpdatedAt: string | null
}

export function MetaAdsIntegrationCard() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [appId, setAppId] = useState('')
  const [adAccountId, setAdAccountId] = useState('')
  const [pixelId, setPixelId] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [accessTokenMasked, setAccessTokenMasked] = useState('')
  const [hasAccessToken, setHasAccessToken] = useState(false)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const res = await fetch('/api/admin/marketing/meta-integration', { cache: 'no-store' })
        const data = (await res.json()) as MetaConfig
        if (!res.ok || !mounted) return
        setEnabled(Boolean(data.enabled))
        setAppId(data.appId || '')
        setAdAccountId(data.adAccountId || '')
        setPixelId(data.pixelId || '')
        setAccessTokenMasked(data.accessTokenMasked || '')
        setHasAccessToken(Boolean(data.hasAccessToken))
        setLastUpdatedAt(data.lastUpdatedAt || null)
      } catch {
        toast.error('Não foi possível carregar integração Meta Ads.')
      } finally {
        if (mounted) setLoading(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  async function handleSave() {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/marketing/meta-integration', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          appId,
          adAccountId,
          pixelId,
          accessToken,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Erro ao salvar integração Meta.')
        return
      }
      toast.success('Integração Meta Ads atualizada.')
      if (accessToken.trim()) {
        setHasAccessToken(true)
        const masked = `${accessToken.slice(0, 4)}********${accessToken.slice(-4)}`
        setAccessTokenMasked(masked)
        setAccessToken('')
      }
      setLastUpdatedAt(new Date().toISOString())
    } catch {
      toast.error('Erro de rede ao salvar integração.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
      <div>
        <h2 className="font-bold text-slate-900 dark:text-white">Conexão Meta Ads</h2>
        <p className="text-xs text-slate-500 mt-1">
          Configure credenciais para consolidar campanhas e leads de tráfego pago.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Carregando configuração…</p>
      ) : (
        <>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-slate-300"
            />
            Ativar leitura de métricas Meta Ads
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">App ID</label>
              <input
                value={appId}
                onChange={(e) => setAppId(e.target.value)}
                placeholder="Meta App ID"
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Ad Account ID</label>
              <input
                value={adAccountId}
                onChange={(e) => setAdAccountId(e.target.value)}
                placeholder="act_123456789"
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pixel ID</label>
            <input
              value={pixelId}
              onChange={(e) => setPixelId(e.target.value)}
              placeholder="Pixel usado na landing"
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Access Token (não exibimos o valor salvo)
            </label>
            <input
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder={hasAccessToken ? 'Preenchido (opcional trocar)' : 'Cole seu token Meta'}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">
              Token atual: {hasAccessToken ? accessTokenMasked || 'configurado' : 'não configurado'}
            </p>
          </div>

          {lastUpdatedAt ? (
            <p className="text-xs text-slate-500">
              Última atualização: {new Date(lastUpdatedAt).toLocaleString('pt-BR')}
            </p>
          ) : null}

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="rounded-xl bg-blue-600 text-white text-sm font-semibold px-4 py-2.5 hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Salvando…' : 'Salvar integração'}
          </button>
        </>
      )}
    </section>
  )
}
