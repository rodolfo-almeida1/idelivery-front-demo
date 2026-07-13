'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import NextImage from 'next/image'
import {
  Calendar,
  Eye,
  Image as ImageIcon,
  Loader2,
  Magnet,
  RefreshCw,
  ShoppingCart,
  Percent,
  Send,
  TrendingUp,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { PanelSwitch } from '@/components/tenant/marketing/PanelSwitch'
import { formatCurrency } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import type { SmartCampaignKey, SmartCampaignState } from '@/lib/marketing/disparos-types'
import { cn } from '@/lib/utils'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'
import { DispatchIntervalSelector } from '@/components/tenant/marketing/DispatchIntervalSelector'
import { DispatchPreviewModal } from '@/components/tenant/marketing/DispatchPreviewModal'
import {
  DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS,
  type DispatchMessageIntervalSeconds,
} from '@/lib/marketing/disparos-safety'

const CAMPAIGNS: {
  key: SmartCampaignKey
  title: string
  description: string
  gradient: string
  icon: typeof Magnet
}[] = [
  {
    key: 'newCustomers',
    title: 'Novos Clientes',
    description: 'Campanha para novos clientes que estão conhecendo seu restaurante',
    gradient: 'from-emerald-100 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/20',
    icon: Magnet,
  },
  {
    key: 'frequency',
    title: 'Aumento de Frequência',
    description: 'Para clientes que já pediram e estão há 14–60 dias sem comprar',
    gradient: 'from-pink-100 to-purple-50 dark:from-pink-950/40 dark:to-purple-950/20',
    icon: Calendar,
  },
  {
    key: 'recovery',
    title: 'Recuperador de Clientes',
    description: 'Clientes inativos há 90+ dias e carrinhos abandonados só desta loja',
    gradient: 'from-blue-100 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/20',
    icon: RefreshCw,
  },
]

type CouponOption = { id: string; code: string }

export function DisparosInteligentesClient() {
  const [settings, setSettings] = useState<Record<SmartCampaignKey, SmartCampaignState> | null>(null)
  const [coupons, setCoupons] = useState<CouponOption[]>([])
  const [audience, setAudience] = useState<Record<string, number>>({})
  const [stats, setStats] = useState<{
    metrics: Array<{ key: string; revenue: number; sends: number; orders: number; conversionPct: number }>
    totals: { orders: number; conversionPct: number; sends: number; statusToday: string }
  } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [messageDrafts, setMessageDrafts] = useState<Partial<Record<SmartCampaignKey, string>>>({})
  const fileInputs = useRef<Partial<Record<SmartCampaignKey, HTMLInputElement | null>>>({})
  const [messageIntervalSeconds, setMessageIntervalSeconds] =
    useState<DispatchMessageIntervalSeconds>(DEFAULT_DISPATCH_MESSAGE_INTERVAL_SECONDS)
  const [previewKey, setPreviewKey] = useState<SmartCampaignKey | null>(null)

  const load = useCallback(async () => {
    const [setRes, coupRes, statsRes] = await Promise.all([
      fetch('/api/marketing/smart-campaigns'),
      fetch('/api/tenant/coupons/active'),
      fetch('/api/marketing/disparos/stats?type=smart'),
    ])
    const setData = await setRes.json()
    const coupData = await coupRes.json()
    const statsData = await statsRes.json()
    if (setRes.ok) {
      setSettings(setData.settings?.smart ?? null)
      const sec = Number(setData.settings?.messageIntervalSeconds)
      if (sec === 15 || sec === 30 || sec === 45) setMessageIntervalSeconds(sec)
    }
    if (coupRes.ok) setCoupons(coupData.coupons || [])
    if (statsRes.ok) setStats(statsData)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const loadAudience = async (key: SmartCampaignKey) => {
    const inactive = settings?.recovery?.inactiveDays ?? 90
    const res = await fetch(
      `/api/marketing/disparos/audience?key=${key}${key === 'recovery' ? `&inactiveDays=${inactive}` : ''}`
    )
    const data = await res.json()
    if (res.ok) setAudience((a) => ({ ...a, [key]: data.total }))
  }

  useEffect(() => {
    if (!settings) return
    for (const key of ['newCustomers', 'frequency', 'recovery'] as SmartCampaignKey[]) {
      void loadAudience(key)
    }
  }, [settings])

  useEffect(() => {
    if (!settings) return
    setMessageDrafts({
      newCustomers: settings.newCustomers?.messageTemplate ?? '',
      frequency: settings.frequency?.messageTemplate ?? '',
      recovery: settings.recovery?.messageTemplate ?? '',
    })
  }, [settings])

  const saveMessageInterval = async (sec: DispatchMessageIntervalSeconds) => {
    setMessageIntervalSeconds(sec)
    try {
      const res = await fetch('/api/marketing/smart-campaigns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageIntervalSeconds: sec }),
      })
      if (!res.ok) throw new Error()
      toast({ title: 'Intervalo entre envios salvo', variant: 'success' })
    } catch {
      toast({ title: 'Erro ao salvar intervalo', variant: 'destructive' })
    }
  }

  const patchSmart = async (key: SmartCampaignKey, patch: Partial<SmartCampaignState>) => {
    setBusy(key)
    try {
      const res = await fetch('/api/marketing/smart-campaigns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smart: { [key]: patch } }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSettings(data.settings?.smart ?? null)
      toast({ title: 'Configuração salva', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar',
        variant: 'destructive',
      })
    } finally {
      setBusy(null)
    }
  }

  const saveMessageTemplate = async (key: SmartCampaignKey) => {
    const template = (messageDrafts[key] ?? '').trim()
    if (!template) {
      toast({ title: 'Escreva uma mensagem antes de salvar', variant: 'destructive' })
      return
    }
    setBusy(`msg-${key}`)
    try {
      const res = await fetch('/api/marketing/smart-campaigns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smart: { [key]: { messageTemplate: template } } }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSettings(data.settings?.smart ?? null)
      toast({ title: 'Mensagem salva', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao salvar mensagem',
        variant: 'destructive',
      })
    } finally {
      setBusy(null)
    }
  }

  const generateMessage = async (key: SmartCampaignKey) => {
    setBusy(`ai-${key}`)
    try {
      const res = await fetch('/api/marketing/disparos/generate-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignKey: key }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Mensagem gerada com IA', variant: 'success' })
      await load()
    } catch (e) {
      toast({ title: 'Erro ao gerar mensagem', variant: 'destructive' })
    } finally {
      setBusy(null)
    }
  }

  const uploadImage = async (key: SmartCampaignKey, file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'Arquivo muito grande. Máximo 5MB.', variant: 'destructive' })
      return
    }
    setBusy(`img-${key}`)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('type', 'tenant')
      const res = await fetch('/api/upload', { method: 'POST', body: formData })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error)
      const patchRes = await fetch('/api/marketing/smart-campaigns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smart: { [key]: { imageUrl: data.url } } }),
      })
      const patchData = await patchRes.json()
      if (!patchRes.ok) throw new Error(patchData.error)
      setSettings(patchData.settings?.smart ?? null)
      toast({ title: 'Imagem do disparo salva', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao enviar imagem',
        variant: 'destructive',
      })
    } finally {
      setBusy(null)
    }
  }

  const removeImage = async (key: SmartCampaignKey) => {
    setBusy(`img-${key}`)
    try {
      const res = await fetch('/api/marketing/smart-campaigns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smart: { [key]: { imageUrl: null } } }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setSettings(data.settings?.smart ?? null)
      toast({ title: 'Imagem removida', variant: 'success' })
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro ao remover imagem',
        variant: 'destructive',
      })
    } finally {
      setBusy(null)
    }
  }

  const runNow = async (key: SmartCampaignKey) => {
    const smart = settings?.[key]
    if (!smart?.enabled) {
      toast({
        title: 'Ative a campanha primeiro',
        description: 'Use o botão no topo do card para ativar antes de disparar.',
        variant: 'destructive',
      })
      return
    }
    const draft = (messageDrafts[key] ?? smart?.messageTemplate ?? '').trim()
    if (!draft) {
      toast({
        title: 'Escreva ou gere uma mensagem',
        description: 'O disparo precisa de uma mensagem antes de ser enviado.',
        variant: 'destructive',
      })
      return
    }
    setBusy(`run-${key}`)
    try {
      if (draft !== (smart?.messageTemplate ?? '').trim()) {
        const saveRes = await fetch('/api/marketing/smart-campaigns', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ smart: { [key]: { messageTemplate: draft } } }),
        })
        const saveData = await saveRes.json()
        if (!saveRes.ok) throw new Error(saveData.error || 'Erro ao salvar mensagem')
        setSettings(saveData.settings?.smart ?? null)
      }

      const res = await fetch('/api/marketing/smart-campaigns/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignKey: key }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      const summary = `${data.sent} enviados · ${data.skipped} ignorados · ${data.failed} falhas`
      if (data.notice) {
        toast({
          title: data.sent > 0 ? 'Disparo executado' : 'Disparo não enviou mensagens',
          description: `${data.notice}\n${summary}`,
          variant: data.sent > 0 ? 'success' : 'destructive',
        })
      } else {
        toast({
          title: 'Disparo executado',
          description: summary,
          variant: data.sent > 0 ? 'success' : 'destructive',
        })
      }
      await load()
    } catch (e) {
      toast({
        title: e instanceof Error ? e.message : 'Erro no disparo',
        variant: 'destructive',
      })
    } finally {
      setBusy(null)
    }
  }

  const metricFor = (key: string) => stats?.metrics?.find((m) => m.key === key)

  return (
    <div className="space-y-8">
      <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
        A IA define o público, gera a mensagem e respeita o controle de spam (intervalo entre campanhas
        para o mesmo cliente). Cada envio aguarda{' '}
        <strong className="font-medium text-gray-700 dark:text-gray-300">{messageIntervalSeconds} segundos</strong>{' '}
        antes do próximo número. Cada loja dispara apenas para os próprios clientes. Disparos automáticos
        rodam via cron entre 9h e 20h.
      </p>

      <DispatchIntervalSelector
        value={messageIntervalSeconds}
        onChange={(sec) => void saveMessageInterval(sec)}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {CAMPAIGNS.map((c) => {
          const Icon = c.icon
          const smart = settings?.[c.key]
          const enabled = smart?.enabled ?? false
          const m = metricFor(c.key)
          return (
            <article
              key={c.key}
              className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900/50"
            >
              <div
                className={cn(
                  'relative flex h-36 items-center justify-center bg-gradient-to-br',
                  c.gradient
                )}
              >
                <Icon className="h-16 w-16 text-gray-700/80 dark:text-gray-200/90" strokeWidth={1.2} />
                <div className="absolute right-3 top-3">
                  <PanelSwitch
                    id={`smart-${c.key}`}
                    checked={enabled}
                    disabled={busy === c.key}
                    onChange={(v) => void patchSmart(c.key, { enabled: v })}
                  />
                </div>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-bold text-gray-900 dark:text-white">{c.title}</h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{c.description}</p>
                <p className="mt-2 flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                  <Users className="h-3.5 w-3.5" />
                  {audience[c.key] ?? '…'} contatos elegíveis
                </p>
                <p className="mt-2 text-sm font-medium text-green-600 dark:text-green-400">
                  ↑ {formatCurrency(m?.revenue ?? 0)} de receita gerada
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-center text-xs dark:border-gray-800">
                  <div>
                    <p className="text-gray-400">Conversão</p>
                    <p className="font-medium">{m?.conversionPct ?? 0}%</p>
                  </div>
                  <div>
                    <p className="text-gray-400">Envios</p>
                    <p className="font-medium">{m?.sends ?? 0}</p>
                  </div>
                  <div>
                    <p className="text-gray-400">Pedidos</p>
                    <p className="font-medium">{m?.orders ?? 0}</p>
                  </div>
                </div>

                <select
                  className="mt-3 w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs dark:border-gray-600 dark:bg-gray-800"
                  value={smart?.couponId || ''}
                  onChange={(e) =>
                    void patchSmart(c.key, { couponId: e.target.value || null })
                  }
                >
                  <option value="">Sem cupom vinculado</option>
                  {coupons.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.code}
                    </option>
                  ))}
                </select>

                <div className="mt-3">
                  <label
                    htmlFor={`smart-message-${c.key}`}
                    className="text-[11px] font-medium text-gray-500 dark:text-gray-400"
                  >
                    Mensagem do disparo
                  </label>
                  <Textarea
                    id={`smart-message-${c.key}`}
                    value={messageDrafts[c.key] ?? smart?.messageTemplate ?? ''}
                    onChange={(e) =>
                      setMessageDrafts((drafts) => ({ ...drafts, [c.key]: e.target.value }))
                    }
                    placeholder="Gere com IA ou escreva a mensagem que será enviada aos clientes..."
                    rows={5}
                    className="mt-1 max-h-44 min-h-[7.5rem] resize-y overflow-y-auto text-xs leading-relaxed dark:border-gray-600 dark:bg-gray-800"
                  />
                  {(messageDrafts[c.key] ?? '') !== (smart?.messageTemplate ?? '') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-1 h-7 px-2 text-xs"
                      disabled={busy === `msg-${c.key}`}
                      onClick={() => void saveMessageTemplate(c.key)}
                    >
                      {busy === `msg-${c.key}` ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : null}
                      Salvar mensagem
                    </Button>
                  )}
                </div>

                <div className="mt-3">
                  <label className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                    Imagem do disparo (opcional)
                  </label>
                  <input
                    ref={(el) => {
                      fileInputs.current[c.key] = el
                    }}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void uploadImage(c.key, file)
                      e.target.value = ''
                    }}
                  />
                  {smart?.imageUrl ? (
                    <div className="mt-1 flex items-center gap-2">
                      <div className="relative h-14 w-14 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
                        <NextImage
                          src={smart.imageUrl}
                          alt="Imagem do disparo"
                          fill
                          sizes="56px"
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={busy === `img-${c.key}`}
                          onClick={() => fileInputs.current[c.key]?.click()}
                        >
                          {busy === `img-${c.key}` ? (
                            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                          ) : (
                            <ImageIcon className="mr-1 h-3 w-3" />
                          )}
                          Trocar
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-red-600 hover:text-red-700 dark:text-red-400"
                          disabled={busy === `img-${c.key}`}
                          onClick={() => void removeImage(c.key)}
                        >
                          <X className="mr-1 h-3 w-3" />
                          Remover
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-1 h-8 w-full text-xs"
                      disabled={busy === `img-${c.key}`}
                      onClick={() => fileInputs.current[c.key]?.click()}
                    >
                      {busy === `img-${c.key}` ? (
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <ImageIcon className="mr-1 h-3 w-3" />
                      )}
                      Adicionar imagem
                    </Button>
                  )}
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(busy)}
                    onClick={() => setPreviewKey(c.key)}
                  >
                    <Eye className="mr-1 h-3 w-3" />
                    Preview
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(busy)}
                    onClick={() => void generateMessage(c.key)}
                  >
                    {busy === `ai-${c.key}` ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <Sparkles className="mr-1 h-3 w-3" />
                    )}
                    Gerar mensagem (IA)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className={cn(enabled && tenantPanelAccent.btnPrimary)}
                    variant={enabled ? 'default' : 'outline'}
                    disabled={Boolean(busy)}
                    onClick={() => void runNow(c.key)}
                  >
                    {busy === `run-${c.key}` ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : null}
                    Disparar agora
                  </Button>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <div>
        <h3 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">Estatísticas gerais</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Total de Pedidos Gerados', value: String(stats?.totals?.orders ?? 0), icon: ShoppingCart },
            {
              label: '% Taxa de Conversão',
              value: `${(stats?.totals?.conversionPct ?? 0).toFixed(1)}%`,
              icon: Percent,
            },
            { label: 'Total de Envios', value: String(stats?.totals?.sends ?? 0), icon: Send },
            {
              label: 'Status (Hoje)',
              value: stats?.totals?.statusToday ?? '—',
              icon: TrendingUp,
            },
          ].map((s) => {
            const Icon = s.icon
            return (
              <div
                key={s.label}
                className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900/40"
              >
                <Icon className="mb-2 h-5 w-5 text-blue-600 dark:text-blue-400" />
                <p className="text-xs text-gray-500">{s.label}</p>
                <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{s.value}</p>
              </div>
            )
          })}
        </div>
      </div>

      {previewKey && (
        <DispatchPreviewModal
          open={Boolean(previewKey)}
          onClose={() => setPreviewKey(null)}
          title={CAMPAIGNS.find((c) => c.key === previewKey)?.title ?? 'Campanha'}
          contentMode={
            settings?.[previewKey]?.imageUrl
              ? 'IMAGE_TEXT'
              : 'TEXT'
          }
          message={messageDrafts[previewKey] ?? settings?.[previewKey]?.messageTemplate ?? ''}
          imageUrl={settings?.[previewKey]?.imageUrl}
          audienceLabel={CAMPAIGNS.find((c) => c.key === previewKey)?.title}
          audienceCount={audience[previewKey]}
          confirmLabel="Confirmar e disparar"
          onConfirm={() => {
            const key = previewKey
            setPreviewKey(null)
            void runNow(key)
          }}
          confirming={busy === `run-${previewKey}`}
        />
      )}
    </div>
  )
}
