'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { HelpCircle, Loader2, Lock, Mic, Save, Sparkles, User } from 'lucide-react'
import { useTenantPlanCapabilities } from '@/contexts/TenantPlanCapabilitiesContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/hooks/useToast'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import { useWhatsAppSessionStatus } from '@/hooks/useWhatsAppSessionStatus'
import { WhatsAppQRCode } from '@/components/tenant/WhatsAppQRCode'
import { AgentPreviewChat } from '@/components/tenant/whatsapp-agent/AgentPreviewChat'
import {
  DEFAULT_WHATSAPP_AGENT_NAME,
  normalizeAgentAvatar,
  normalizeAgentPersonality,
  normalizeEmojiUsage,
  WHATSAPP_AGENT_AVATARS,
  WHATSAPP_AGENT_PERSONALITIES,
  WHATSAPP_EMOJI_USAGE_OPTIONS,
  type WhatsAppAgentPersonality,
  type WhatsAppEmojiUsage,
} from '@/lib/whatsapp/agent-settings'
import type { TenantSettings } from '@/types/tenant-settings'

function ModernSwitch({
  id,
  checked,
  disabled,
  onChange,
  'aria-label': ariaLabel,
}: {
  id: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
  'aria-label': string
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-8 w-[3.25rem] shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:focus-visible:ring-offset-[#12100e] ${
        checked ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
      }`}
    >
      <span
        aria-hidden
        className={`pointer-events-none absolute top-1 h-6 w-6 rounded-full bg-white shadow-md ring-1 ring-black/5 transition-transform duration-200 ease-out ${
          checked ? 'translate-x-[1.35rem]' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

function ComingSoonBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 ${className}`}
    >
      Em breve
    </span>
  )
}

type AttendantSourceTab = 'avatars' | 'famous' | 'voice'

function PillSelect<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (id: T) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = opt.id === value
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              active
                ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400/70 dark:bg-blue-950/40 dark:text-blue-200'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:border-white/20'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

function formatPhoneDisplay(phone: string | null | undefined): string | null {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const d = digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  }
  return phone ?? null
}

type AgentDraft = {
  whatsappEnabled: boolean
  whatsappBotActive: boolean
  whatsappAgentName: string
  whatsappAgentAvatar: string
  whatsappAgentPersonality: WhatsAppAgentPersonality
  whatsappEmojiUsage: WhatsAppEmojiUsage
  whatsappObjectivePersonality: boolean
  whatsappAudioResponses: boolean
  whatsappMenuLinkAsButton: boolean
  whatsappAdvancedPersonality: boolean
  whatsappAdvancedPersonalityText: string
}

function draftFromSettings(s: TenantSettings): AgentDraft {
  return {
    whatsappEnabled: s.whatsappEnabled,
    whatsappBotActive: s.whatsappBotActive !== false,
    whatsappAgentName:
      String(s.whatsappAgentName ?? DEFAULT_WHATSAPP_AGENT_NAME).trim() || DEFAULT_WHATSAPP_AGENT_NAME,
    whatsappAgentAvatar: normalizeAgentAvatar(s.whatsappAgentAvatar),
    whatsappAgentPersonality: normalizeAgentPersonality(s.whatsappAgentPersonality),
    whatsappEmojiUsage: normalizeEmojiUsage(s.whatsappEmojiUsage),
    whatsappObjectivePersonality: Boolean(s.whatsappObjectivePersonality),
    whatsappAudioResponses: s.whatsappAudioResponses !== false,
    whatsappMenuLinkAsButton: Boolean(s.whatsappMenuLinkAsButton),
    whatsappAdvancedPersonality: Boolean(s.whatsappAdvancedPersonality),
    whatsappAdvancedPersonalityText: String(s.whatsappAdvancedPersonalityText ?? ''),
  }
}

export function WhatsAppAgentSettingsBrendi() {
  const router = useRouter()
  const plan = useTenantPlanCapabilities()
  const hasFullAgent = plan.isLegacyUnrestricted || plan.whatsappFullAgent
  const { settings, setSettings, loading, saving, saveSettings } = useTenantSettings()
  const [draft, setDraft] = useState<AgentDraft | null>(null)
  const [savingToggle, setSavingToggle] = useState(false)
  const [attendantSourceTab, setAttendantSourceTab] = useState<AttendantSourceTab>('avatars')

  const waEnabled = draft?.whatsappEnabled ?? false
  const { status: sessionStatus, isConnected, refresh: refreshSession } = useWhatsAppSessionStatus(waEnabled)

  const showQrSection =
    waEnabled && Boolean(settings?.whatsappClientId) && Boolean(settings?.whatsappBotToken)

  const connectedPhone = useMemo(
    () => formatPhoneDisplay(settings?.phone),
    [settings?.phone]
  )

  const patchDraft = useCallback((partial: Partial<AgentDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...partial } : prev))
  }, [])

  useEffect(() => {
    if (settings) setDraft(draftFromSettings(settings))
  }, [settings])

  const persistPartial = async (partial: Partial<TenantSettings>, rollback?: () => void) => {
    if (!settings) return false
    const merged = { ...settings, ...partial }
    setSettings(merged)
    try {
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          Object.fromEntries(
            Object.entries(partial).filter(([, v]) => v !== undefined)
          )
        ),
      })
      const response = await res.json().catch(() => ({}))
      const updated = response.data ?? response
      if (res.ok && updated && typeof updated === 'object') {
        setSettings((prev) => (prev ? { ...prev, ...updated } : prev))
        setDraft(draftFromSettings({ ...merged, ...updated } as TenantSettings))
        return true
      }
      rollback?.()
      toast({ title: 'Erro', description: response.error || 'Não foi possível salvar.', variant: 'destructive' })
      return false
    } catch {
      rollback?.()
      toast({ title: 'Erro ao salvar.', variant: 'destructive' })
      return false
    }
  }

  const handleSaveAll = async () => {
    if (!draft || !settings) return
    const ok = await saveSettings({
      whatsappAgentName: draft.whatsappAgentName,
      whatsappAgentAvatar: draft.whatsappAgentAvatar,
      whatsappAgentPersonality: draft.whatsappAgentPersonality,
      whatsappEmojiUsage: draft.whatsappEmojiUsage,
      whatsappObjectivePersonality: draft.whatsappObjectivePersonality,
      whatsappAudioResponses: draft.whatsappAudioResponses,
      whatsappMenuLinkAsButton: draft.whatsappMenuLinkAsButton,
      whatsappAdvancedPersonality: draft.whatsappAdvancedPersonality,
      whatsappAdvancedPersonalityText: draft.whatsappAdvancedPersonalityText.trim() || null,
    })
    if (ok && settings.whatsappEnabled && !settings.whatsappClientId) {
      await new Promise((r) => setTimeout(r, 1200))
      const res = await fetch('/api/tenant/settings', { cache: 'no-store' })
      if (res.ok) {
        const updated = await res.json()
        setSettings(updated)
        setDraft(draftFromSettings(updated))
      }
    }
    router.refresh()
  }

  const toggleIntegration = async (next: boolean) => {
    if (!settings || !draft) return
    const prev = { ...draft, whatsappEnabled: settings.whatsappEnabled }
    patchDraft({ whatsappEnabled: next })
    setSavingToggle(true)
    const ok = await persistPartial(
      { whatsappEnabled: next },
      () => patchDraft({ whatsappEnabled: prev.whatsappEnabled })
    )
    setSavingToggle(false)
    if (ok) {
      toast({
        title: next ? 'Integração ativada' : 'Integração pausada',
        description: next
          ? 'Credenciais do WhatsApp mantidas — reconecte o aparelho se necessário.'
          : 'O agente não responde até reativar. Sua conexão no servidor foi preservada.',
        variant: 'success',
      })
      router.refresh()
    }
  }

  const toggleBotActive = async (next: boolean) => {
    if (!settings || !draft) return
    const prevActive = draft.whatsappBotActive
    patchDraft({ whatsappBotActive: next })
    setSavingToggle(true)
    const ok = await persistPartial(
      { whatsappBotActive: next },
      () => patchDraft({ whatsappBotActive: prevActive })
    )
    setSavingToggle(false)
    if (ok) {
      toast({ title: next ? 'Atendimento automático ativo' : 'Atendimento pausado', variant: 'success' })
    }
  }

  if (loading || !settings || !draft) {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-gray-500 dark:text-gray-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Carregando configurações…
      </div>
    )
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_min(380px,100%)] xl:items-start">
      <div className="min-w-0 space-y-6">
        {/* Cabeçalho principal */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1c1a17] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-start gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-lg font-bold text-gray-900 dark:text-white">
                {hasFullAgent ? 'Atendimento automático' : 'WhatsApp da loja'}
                <HelpCircle className="h-4 w-4 text-gray-400" aria-hidden />
              </h2>
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
                {hasFullAgent
                  ? 'O agente tira dúvidas no WhatsApp e direciona pedidos ao cardápio digital.'
                  : 'Conecte o número para enviar avisos de pedido ao cliente (recebido, em produção, saiu para entrega ou pronto para retirada).'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:justify-end">
            {hasFullAgent ? (
              <div className="flex items-center gap-2">
                <Label htmlFor="auto-service" className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  Ativar
                </Label>
                <ModernSwitch
                  id="auto-service"
                  checked={draft.whatsappEnabled && draft.whatsappBotActive}
                  disabled={savingToggle || !draft.whatsappEnabled}
                  onChange={(v) => {
                    if (!draft.whatsappEnabled) {
                      void toggleIntegration(true)
                      return
                    }
                    void toggleBotActive(v)
                  }}
                  aria-label="Atendimento automático"
                />
              </div>
            ) : null}
            {hasFullAgent ? (
              <Button
                type="button"
                onClick={() => void handleSaveAll()}
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                <Save className="mr-2 h-4 w-4" />
                {saving ? 'Salvando…' : 'Salvar alterações'}
              </Button>
            ) : null}
          </div>
        </div>

        {!hasFullAgent ? (
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-900/40 dark:bg-amber-950/25">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div>
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                  Agente IA no plano Crescimento
                </p>
                <p className="mt-1 text-xs leading-relaxed text-amber-800/90 dark:text-amber-200/90">
                  No Básico, o WhatsApp envia apenas atualizações de status do pedido. Para o agente atender,
                  enviar link do cardápio e tirar dúvidas automaticamente, faça upgrade.
                </p>
                <Link
                  href="/meu-plano"
                  className="mt-3 inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Ver planos →
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {/* Integração + agente ativo */}
        <section className="space-y-3 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1c1a17] sm:p-5">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">
            {hasFullAgent ? 'Configurações do agente' : 'Conexão do WhatsApp'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {hasFullAgent
              ? 'Integre o número da loja e conecte o aparelho com QR Code. Desativar a integração não apaga suas credenciais.'
              : 'Ative a integração e conecte o aparelho da loja com QR Code para liberar os avisos automáticos.'}
          </p>

          <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/80 px-4 py-3.5 dark:border-white/[0.06] dark:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-white">Integração com WhatsApp</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">Permite usar o agente nesta loja.</p>
            </div>
            <ModernSwitch
              id="wa-enabled"
              checked={draft.whatsappEnabled}
              disabled={savingToggle}
              onChange={(v) => void toggleIntegration(v)}
              aria-label="Integração WhatsApp"
            />
          </div>

          {hasFullAgent && draft.whatsappEnabled ? (
            <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-gray-50/80 px-4 py-3.5 dark:border-white/[0.06] dark:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Agente ativo</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Pausar não desconecta o WhatsApp — só interrompe respostas automáticas.
                </p>
              </div>
              <ModernSwitch
                id="wa-bot-active"
                checked={draft.whatsappBotActive}
                disabled={savingToggle}
                onChange={(v) => void toggleBotActive(v)}
                aria-label="Agente ativo"
              />
            </div>
          ) : null}
        </section>

        {/* Status conexão */}
        {draft.whatsappEnabled ? (
          <section className="rounded-2xl border border-sky-200/80 bg-sky-50/60 p-4 dark:border-sky-500/25 dark:bg-sky-950/25">
            {sessionStatus === 'checking' ? (
              <p className="text-sm text-sky-800 dark:text-sky-200">
                <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                Verificando conexão…
              </p>
            ) : isConnected ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-sky-900 dark:text-sky-100">
                  {connectedPhone
                    ? `Nº conectado: ${connectedPhone}`
                    : 'WhatsApp conectado nesta loja'}
                </p>
                <p className="text-xs text-sky-700 dark:text-sky-300">
                  Para desconectar, use o botão na seção do aparelho abaixo.
                </p>
              </div>
            ) : (
              <p className="text-sm text-sky-900 dark:text-sky-100">
                WhatsApp ainda não conectado — gere o QR Code na seção &quot;Aparelho da loja&quot;.
              </p>
            )}
          </section>
        ) : null}

        {hasFullAgent ? (
        <section className="space-y-4 rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1c1a17] sm:p-5">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">Configure seu atendente</h3>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-amber-50 text-3xl shadow-inner dark:from-blue-950/50 dark:to-amber-950/30">
              {WHATSAPP_AGENT_AVATARS.find((a) => a.id === draft.whatsappAgentAvatar)?.emoji ?? '👨‍🍳'}
            </div>
            <div className="min-w-0 flex-1 space-y-4">
              <div>
                <Label htmlFor="agent-name">Nome do(a) atendente</Label>
                <Input
                  id="agent-name"
                  value={draft.whatsappAgentName}
                  onChange={(e) => patchDraft({ whatsappAgentName: e.target.value })}
                  maxLength={40}
                  className="mt-1.5 dark:border-white/10 dark:bg-white/5"
                  placeholder="Ex.: Dani"
                />
              </div>
              <div className="space-y-2 sm:border-l sm:border-gray-100 sm:pl-4 dark:sm:border-white/[0.06]">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-gray-200/90 bg-gray-50/50 px-3 py-2.5 opacity-90 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-medium text-gray-700 dark:text-gray-200">
                        Permitir respostas com áudio
                      </p>
                      <ComingSoonBadge />
                    </div>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400">
                      O atendente responderá com nota de voz no WhatsApp.
                    </p>
                  </div>
                  <ModernSwitch
                    id="audio-out"
                    checked={false}
                    disabled
                    onChange={() => {}}
                    aria-label="Permitir respostas com áudio (em breve)"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 px-3 py-2.5 dark:border-white/[0.06]">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-800 dark:text-gray-100">
                      Usar personalidade objetiva
                    </p>
                    <p className="text-[10px] text-gray-500 dark:text-gray-400">Respostas mais curtas.</p>
                  </div>
                  <ModernSwitch
                    id="objective"
                    checked={draft.whatsappObjectivePersonality}
                    onChange={(v) => patchDraft({ whatsappObjectivePersonality: v })}
                    aria-label="Personalidade objetiva"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50/60 px-3 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.03]">
            <div>
              <p className="text-xs font-medium text-gray-800 dark:text-gray-100">
                Entender áudios do cliente
              </p>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">
                Transcreve mensagens de voz que o cliente enviar (resposta continua em texto).
              </p>
            </div>
            <ModernSwitch
              id="audio-in"
              checked={draft.whatsappAudioResponses}
              onChange={(v) => patchDraft({ whatsappAudioResponses: v })}
              aria-label="Entender áudios do cliente"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Escolha seu atendente
            </p>
            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setAttendantSourceTab('avatars')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${
                  attendantSourceTab === 'avatars'
                    ? 'border-blue-500 bg-blue-600 text-white shadow-sm dark:border-blue-400 dark:bg-blue-600'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-white/10 dark:bg-white/5 dark:text-gray-200'
                }`}
              >
                <User className="h-4 w-4 shrink-0" />
                Avatares iDelivery
              </button>
              <button
                type="button"
                onClick={() => setAttendantSourceTab('famous')}
                className={`relative flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${
                  attendantSourceTab === 'famous'
                    ? 'border-gray-300 bg-gray-100 text-gray-800 dark:border-white/20 dark:bg-white/10 dark:text-gray-100'
                    : 'border-gray-200 bg-white text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-gray-400'
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0 opacity-70" />
                Famosos
                <ComingSoonBadge className="absolute -right-1 -top-1 scale-90" />
              </button>
              <button
                type="button"
                onClick={() => setAttendantSourceTab('voice')}
                className={`relative flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${
                  attendantSourceTab === 'voice'
                    ? 'border-gray-300 bg-gray-100 text-gray-800 dark:border-white/20 dark:bg-white/10 dark:text-gray-100'
                    : 'border-gray-200 bg-white text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-gray-400'
                }`}
              >
                <Mic className="h-4 w-4 shrink-0 opacity-70" />
                Crie sua voz
                <ComingSoonBadge className="absolute -right-1 -top-1 scale-90" />
              </button>
            </div>

            {attendantSourceTab === 'avatars' ? (
              <div className="flex flex-wrap gap-2">
                {WHATSAPP_AGENT_AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => patchDraft({ whatsappAgentAvatar: av.id })}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition ${
                      draft.whatsappAgentAvatar === av.id
                        ? 'border-blue-500 bg-blue-50 dark:border-blue-400/60 dark:bg-blue-950/30'
                        : 'border-gray-200 bg-white dark:border-white/10 dark:bg-white/5'
                    }`}
                  >
                    <span className="text-lg">{av.emoji}</span>
                    <span className="text-xs font-medium text-gray-700 dark:text-gray-200">{av.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-amber-200/80 bg-amber-50/40 px-4 py-6 text-center dark:border-amber-700/40 dark:bg-amber-950/20">
                <ComingSoonBadge className="mb-3" />
                {attendantSourceTab === 'voice' ? (
                  <>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                      Use a sua voz no atendimento
                    </p>
                    <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                      Grave frases guiadas para criar um atendente com a sua voz. Ela será usada nas respostas
                      automáticas no WhatsApp.
                    </p>
                    <Button
                      type="button"
                      disabled
                      className="mt-4 bg-blue-600/60 opacity-80"
                      aria-disabled
                    >
                      Criar minha voz
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">Vozes famosas</p>
                    <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                      Escolha estilos de voz prontos para o atendente. Estamos finalizando esta opção.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
              Selecione a personalidade principal
            </p>
            <PillSelect
              value={draft.whatsappAgentPersonality}
              options={WHATSAPP_AGENT_PERSONALITIES}
              onChange={(id) => patchDraft({ whatsappAgentPersonality: id })}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-gray-700 dark:text-gray-300">Uso de emojis</p>
            <PillSelect
              value={draft.whatsappEmojiUsage}
              options={WHATSAPP_EMOJI_USAGE_OPTIONS}
              onChange={(id) => patchDraft({ whatsappEmojiUsage: id })}
            />
          </div>

          <div className="space-y-3 border-t border-gray-100 pt-4 dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Personalidade avançada</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Instruções extras para o atendente (até 2000 caracteres).
                </p>
              </div>
              <ModernSwitch
                id="advanced-personality"
                checked={draft.whatsappAdvancedPersonality}
                onChange={(v) => patchDraft({ whatsappAdvancedPersonality: v })}
                aria-label="Personalidade avançada"
              />
            </div>
            {draft.whatsappAdvancedPersonality ? (
              <Textarea
                value={draft.whatsappAdvancedPersonalityText}
                onChange={(e) => patchDraft({ whatsappAdvancedPersonalityText: e.target.value })}
                maxLength={2000}
                rows={4}
                placeholder="Ex.: Sempre mencionar promoção de terça. Nunca oferecer entrega fora da área."
                className="text-sm dark:border-white/10 dark:bg-white/5"
              />
            ) : null}
          </div>

          <div className="space-y-2 border-t border-gray-100 pt-4 dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Link do cardápio</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Destaca o link do cardápio nas mensagens (formato CTA).
                </p>
              </div>
              <ModernSwitch
                id="menu-button"
                checked={draft.whatsappMenuLinkAsButton}
                onChange={(v) => patchDraft({ whatsappMenuLinkAsButton: v })}
                aria-label="Link do cardápio em destaque"
              />
            </div>
          </div>
        </section>
        ) : null}

        {/* QR */}
        {showQrSection ? (
          <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#1c1a17] sm:p-5">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Aparelho da loja</h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              O QR Code só é gerado quando você solicitar, para economizar recursos do servidor.
            </p>
            <div className="mt-4">
              <WhatsAppQRCode
                embedded
                tenantId={settings.id}
                onConnected={() => {
                  toast({ title: 'WhatsApp conectado!', variant: 'success' })
                  void refreshSession()
                  fetch('/api/tenant/settings', { cache: 'no-store' })
                    .then((r) => r.json())
                    .then((data) => {
                      setSettings(data)
                      setDraft(draftFromSettings(data))
                    })
                    .catch(console.error)
                }}
              />
            </div>
          </section>
        ) : null}

        {draft.whatsappEnabled && !settings.whatsappClientId ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
            Toque em <strong>Salvar alterações</strong> para criar o cliente no servidor; depois conecte o aparelho.
          </p>
        ) : null}
      </div>

      {hasFullAgent ? (
        <div className="xl:sticky xl:top-4">
          <AgentPreviewChat
            storeName={settings.name}
            agentName={draft.whatsappAgentName}
            agentAvatar={draft.whatsappAgentAvatar}
          />
        </div>
      ) : null}
    </div>
  )
}
