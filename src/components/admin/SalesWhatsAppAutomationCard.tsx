'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

type WhatsAppState = {
  enabled: boolean
  autonomousInboundEnabled: boolean
  autonomousReplyCooldownMinutes: number
  autoWelcomeEnabled: boolean
  followUpEnabled: boolean
  followUpD1Enabled: boolean
  followUpD3Enabled: boolean
  followUpD7Enabled: boolean
  coldLeadRecoveryEnabled: boolean
  contactSlaMinutes: number
  activationOfferEnabled: boolean
  activationOfferText: string | null
  socialProofEnabled: boolean
  socialProofText: string | null
  conciergeEnabled: boolean
  abTestingEnabled: boolean
  abVariantBWeight: number
  leadScoringEnabled: boolean
  botApiUrl: string
  clientIdConfigured: boolean
  apiKeyConfigured: boolean
  sessionId: string | null
  sessionStatus: string
  qrCode: string | null
  updatedAt: string | null
}

/** Tempo mínimo com o mesmo QR visível antes de renovar sessão na Evolution. */
const QR_VISIBLE_TTL_MS = 30_000

const initialState: WhatsAppState = {
  enabled: false,
  autonomousInboundEnabled: false,
  autonomousReplyCooldownMinutes: 45,
  autoWelcomeEnabled: true,
  followUpEnabled: true,
  followUpD1Enabled: true,
  followUpD3Enabled: true,
  followUpD7Enabled: true,
  coldLeadRecoveryEnabled: true,
  contactSlaMinutes: 5,
  activationOfferEnabled: true,
  activationOfferText: '',
  socialProofEnabled: true,
  socialProofText: '',
  conciergeEnabled: true,
  abTestingEnabled: true,
  abVariantBWeight: 50,
  leadScoringEnabled: true,
  botApiUrl: 'http://127.0.0.1:8860',
  clientIdConfigured: false,
  apiKeyConfigured: false,
  sessionId: null,
  sessionStatus: 'DISCONNECTED',
  qrCode: null,
  updatedAt: null,
}

function isConnectedStatus(status: string) {
  return status === 'READY' || status === 'AUTHENTICATED'
}

function isAwaitingQrStatus(status: string) {
  return status === 'QR_CODE_PENDING' || status === 'CONNECTING'
}

function normalizeQrImageSrc(qr: string): string {
  const trimmed = qr.trim()
  if (trimmed.startsWith('data:image')) return trimmed
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  return `data:image/png;base64,${trimmed}`
}

function isValidQrPayload(qr: string | null | undefined): qr is string {
  return Boolean(qr && typeof qr === 'string' && qr.length > 100 && !qr.includes('@'))
}

export function SalesWhatsAppAutomationCard() {
  const [state, setState] = useState<WhatsAppState>(initialState)
  const [displayQr, setDisplayQr] = useState<string | null>(null)
  const [qrHint, setQrHint] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [workingAction, setWorkingAction] = useState<'connect' | 'disconnect' | 'refresh' | null>(null)
  const [runningAutomation, setRunningAutomation] = useState(false)

  const qrShownAtRef = useRef<number | null>(null)
  const renewingQrRef = useRef(false)
  const sessionStatusRef = useRef(state.sessionStatus)

  useEffect(() => {
    sessionStatusRef.current = state.sessionStatus
  }, [state.sessionStatus])

  const isQrDisplayLocked = useCallback(
    () => Boolean(qrShownAtRef.current && Date.now() - qrShownAtRef.current < QR_VISIBLE_TTL_MS),
    []
  )

  const markQrDisplayed = useCallback((qr: string) => {
    setDisplayQr(normalizeQrImageSrc(qr))
    qrShownAtRef.current = Date.now()
    setQrHint('Escaneie o QR Code com o WhatsApp do time comercial.')
  }, [])

  const applyServerPayload = useCallback(
    (data: Record<string, unknown>) => {
      setState((prev) => ({ ...prev, ...data } as WhatsAppState))

      const status = String(data.sessionStatus || '')
      const qrRaw = typeof data.qrCode === 'string' ? data.qrCode : null

      if (isConnectedStatus(status)) {
        setDisplayQr(null)
        qrShownAtRef.current = null
        setQrHint(null)
        return
      }

      if (isValidQrPayload(qrRaw)) {
        markQrDisplayed(qrRaw)
        return
      }

      if (qrShownAtRef.current && isQrDisplayLocked()) {
        return
      }

      if (!qrRaw) {
        setDisplayQr(null)
        qrShownAtRef.current = null
      }
    },
    [isQrDisplayLocked, markQrDisplayed]
  )

  async function fetchWhatsAppState(): Promise<Record<string, unknown> | null> {
    const res = await fetch('/api/admin/marketing/whatsapp', { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error((data as { error?: string }).error || 'Falha ao carregar WhatsApp comercial')
      return null
    }
    return data as Record<string, unknown>
  }

  async function loadState() {
    setLoading(true)
    try {
      const data = await fetchWhatsAppState()
      if (data) applyServerPayload(data)
    } catch {
      toast.error('Erro de rede ao carregar WhatsApp comercial')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadState()
  }, [])

  const patchConfig = useCallback(async (patch: Partial<WhatsAppState>) => {
    const res = await fetch('/api/admin/marketing/whatsapp', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(data.error || 'Erro ao salvar configuração')
      return false
    }
    return true
  }, [])

  async function saveConfig() {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/marketing/whatsapp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: state.enabled,
          autonomousInboundEnabled: state.autonomousInboundEnabled,
          autonomousReplyCooldownMinutes: state.autonomousReplyCooldownMinutes,
          autoWelcomeEnabled: state.autoWelcomeEnabled,
          followUpEnabled: state.followUpEnabled,
          followUpD1Enabled: state.followUpD1Enabled,
          followUpD3Enabled: state.followUpD3Enabled,
          followUpD7Enabled: state.followUpD7Enabled,
          coldLeadRecoveryEnabled: state.coldLeadRecoveryEnabled,
          contactSlaMinutes: state.contactSlaMinutes,
          activationOfferEnabled: state.activationOfferEnabled,
          activationOfferText: state.activationOfferText || null,
          socialProofEnabled: state.socialProofEnabled,
          socialProofText: state.socialProofText || null,
          conciergeEnabled: state.conciergeEnabled,
          abTestingEnabled: state.abTestingEnabled,
          abVariantBWeight: state.abVariantBWeight,
          leadScoringEnabled: state.leadScoringEnabled,
          botApiUrl: state.botApiUrl,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Erro ao salvar configuração')
        return
      }
      toast.success('Configuração WhatsApp comercial salva.')
      await loadState()
    } catch {
      toast.error('Erro de rede ao salvar configuração')
    } finally {
      setSaving(false)
    }
  }

  async function runAutomationNow() {
    setRunningAutomation(true)
    try {
      const res = await fetch('/api/admin/marketing/whatsapp-automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 80 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || 'Erro ao rodar automação comercial')
        return
      }
      toast.success(
        `Automação executada: ${data.sent ?? 0} envios, ${data.failed ?? 0} falhas, ${data.skipped ?? 0} ignorados.`
      )
      await loadState()
    } catch {
      toast.error('Erro de rede ao rodar automação')
    } finally {
      setRunningAutomation(false)
    }
  }

  function humanizeApiError(data: Record<string, unknown>, fallback: string): string {
    const raw = (typeof data.error === 'string' && data.error) || (typeof data.message === 'string' && data.message) || ''
    if (raw.toLowerCase().includes('api key') || raw.includes('X-API-Key')) {
      return 'Evolution API inacessível ou chave inválida. Confirme WHATSAPP_EVOLUTION_URL/KEY no servidor e tente Conectar novamente.'
    }
    try {
      const t = raw.trim()
      if (t.startsWith('{')) {
        const j = JSON.parse(t) as { message?: string }
        if (j.message) return j.message
      }
    } catch {
      /* ignore */
    }
    return raw || fallback
  }

  async function postAction(action: 'connect' | 'disconnect' | 'refresh') {
    const res = await fetch('/api/admin/marketing/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return { res, data }
  }

  async function renewExpiredQr() {
    if (renewingQrRef.current || isConnectedStatus(sessionStatusRef.current)) return
    const shownAt = qrShownAtRef.current
    if (!shownAt || Date.now() - shownAt < QR_VISIBLE_TTL_MS) return

    renewingQrRef.current = true
    setQrHint('Gerando novo QR Code…')
    try {
      await postAction('disconnect')
      qrShownAtRef.current = null
      setDisplayQr(null)
      const { res, data } = await postAction('connect')
      if (!res.ok) {
        toast.error(humanizeApiError(data, 'Não foi possível renovar o QR Code.'))
        return
      }
      applyServerPayload(data)
      toast.message('Novo QR Code gerado. Escaneie em até 30 segundos.')
    } catch {
      toast.error('Erro de rede ao renovar QR Code')
    } finally {
      renewingQrRef.current = false
    }
  }

  async function runAction(action: 'connect' | 'disconnect' | 'refresh') {
    setWorkingAction(action)
    try {
      const { res, data } = await postAction(action)
      if (!res.ok) {
        toast.error(humanizeApiError(data, `Erro ao executar ${action}`))
        return
      }
      applyServerPayload(data)
      if (action === 'connect') toast.success('Sessão comercial iniciada.')
      if (action === 'disconnect') {
        setDisplayQr(null)
        qrShownAtRef.current = null
        setQrHint(null)
        toast.success('Sessão comercial desconectada.')
      }
      if (action === 'refresh') toast.success('Status atualizado.')
    } catch {
      toast.error('Erro de rede no canal comercial')
    } finally {
      setWorkingAction(null)
    }
  }

  useEffect(() => {
    if (!displayQr || isConnectedStatus(state.sessionStatus)) return

    const shownAt = qrShownAtRef.current ?? Date.now()
    const remaining = QR_VISIBLE_TTL_MS - (Date.now() - shownAt)
    const delay = Math.max(remaining, 500)

    const timer = setTimeout(() => {
      if (isConnectedStatus(sessionStatusRef.current)) return
      void renewExpiredQr()
    }, delay)

    return () => clearTimeout(timer)
  }, [displayQr, state.sessionStatus])

  useEffect(() => {
    if (!displayQr || isConnectedStatus(state.sessionStatus)) return

    const interval = setInterval(() => {
      if (isConnectedStatus(sessionStatusRef.current)) return
      void (async () => {
        const data = await fetchWhatsAppState()
        if (!data) return
        if (isConnectedStatus(String(data.sessionStatus || ''))) {
          applyServerPayload(data)
          return
        }
        if (isValidQrPayload(typeof data.qrCode === 'string' ? data.qrCode : null)) {
          applyServerPayload(data)
          return
        }
        if (isQrDisplayLocked()) {
          setState((prev) => ({
            ...prev,
            sessionStatus: isAwaitingQrStatus(String(data.sessionStatus || ''))
              ? 'QR_CODE_PENDING'
              : prev.sessionStatus,
            sessionId: (data.sessionId as string | null) ?? prev.sessionId,
          }))
          return
        }
        applyServerPayload(data)
      })()
    }, 5000)

    return () => clearInterval(interval)
  }, [displayQr, state.sessionStatus, applyServerPayload, isQrDisplayLocked])

  const statusLabel = isConnectedStatus(state.sessionStatus)
    ? 'Conectado'
    : displayQr || isAwaitingQrStatus(state.sessionStatus)
      ? 'Aguardando leitura do QR'
      : 'Desconectado'

  const qrSecondsLeft =
    displayQr && qrShownAtRef.current
      ? Math.max(0, Math.ceil((QR_VISIBLE_TTL_MS - (Date.now() - qrShownAtRef.current)) / 1000))
      : null

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
      <div>
        <h2 className="font-bold text-slate-900 dark:text-white">WhatsApp Comercial (Automação)</h2>
        <p className="text-xs text-slate-500 mt-1">
          Canal separado para vendas/onboarding (Evolution API). Não interfere no bot dos tenants.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Carregando canal comercial…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={state.enabled}
                onChange={async (e) => {
                  const enabled = e.target.checked
                  setState((prev) => ({ ...prev, enabled }))
                  if (await patchConfig({ enabled })) {
                    toast.success(enabled ? 'Canal comercial ativado.' : 'Canal comercial desativado.')
                  }
                }}
              />
              Ativar canal comercial (envios D0 / follow-up)
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/80 dark:border-indigo-900/50 dark:bg-indigo-950/30 px-3 py-2">
              <input
                type="checkbox"
                checked={state.autonomousInboundEnabled}
                disabled={!state.enabled}
                onChange={async (e) => {
                  const autonomousInboundEnabled = e.target.checked
                  setState((prev) => ({ ...prev, autonomousInboundEnabled }))
                  if (await patchConfig({ autonomousInboundEnabled })) {
                    toast.success(
                      autonomousInboundEnabled
                        ? 'Agente autônomo ativado.'
                        : 'Agente autônomo desativado.'
                    )
                  }
                }}
              />
              <span>
                <strong>Agente autônomo</strong> — responde leads automaticamente no inbound
                <span className="block text-[11px] font-normal text-indigo-800/90 dark:text-indigo-200/80 mt-0.5">
                  Pausa ao enviar mensagem pelo CRM ou pelo WhatsApp comercial. Cooldown entre respostas.
                </span>
              </span>
            </label>
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cooldown do agente (minutos)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                disabled={!state.enabled || !state.autonomousInboundEnabled}
                value={state.autonomousReplyCooldownMinutes}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    autonomousReplyCooldownMinutes: Math.max(
                      5,
                      Math.min(240, Number(e.target.value || 45))
                    ),
                  }))
                }
                className="mt-1 w-full max-w-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.autoWelcomeEnabled}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, autoWelcomeEnabled: e.target.checked }))
                }
              />
              Enviar boas-vindas D0 automático
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.followUpEnabled}
                onChange={(e) => setState((prev) => ({ ...prev, followUpEnabled: e.target.checked }))}
              />
              Ativar follow-up automático
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.followUpD1Enabled}
                onChange={(e) => setState((prev) => ({ ...prev, followUpD1Enabled: e.target.checked }))}
                disabled={!state.followUpEnabled}
              />
              Follow-up D1 (24h)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.followUpD3Enabled}
                onChange={(e) => setState((prev) => ({ ...prev, followUpD3Enabled: e.target.checked }))}
                disabled={!state.followUpEnabled}
              />
              Follow-up D3 (72h)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.followUpD7Enabled}
                onChange={(e) => setState((prev) => ({ ...prev, followUpD7Enabled: e.target.checked }))}
                disabled={!state.followUpEnabled}
              />
              Follow-up D7 (168h)
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={state.coldLeadRecoveryEnabled}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, coldLeadRecoveryEnabled: e.target.checked }))
                }
              />
              Campanha de recuperação de lead frio
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.activationOfferEnabled}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, activationOfferEnabled: e.target.checked }))
                }
              />
              Inserir oferta de ativação
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.socialProofEnabled}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, socialProofEnabled: e.target.checked }))
                }
              />
              Inserir prova social
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={state.conciergeEnabled}
                onChange={(e) => setState((prev) => ({ ...prev, conciergeEnabled: e.target.checked }))}
              />
              CTA de ativação concierge (atendimento humano)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.abTestingEnabled}
                onChange={(e) => setState((prev) => ({ ...prev, abTestingEnabled: e.target.checked }))}
              />
              Teste A/B de mensagens
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={state.leadScoringEnabled}
                onChange={(e) => setState((prev) => ({ ...prev, leadScoringEnabled: e.target.checked }))}
              />
              Lead scoring automático
            </label>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Peso da variante B no A/B (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={state.abVariantBWeight}
              disabled={!state.abTestingEnabled}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  abVariantBWeight: Math.max(0, Math.min(100, Number(e.target.value || 50))),
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Texto da oferta de ativação
            </label>
            <textarea
              value={state.activationOfferText || ''}
              onChange={(e) => setState((prev) => ({ ...prev, activationOfferText: e.target.value }))}
              rows={2}
              placeholder="Ex.: Assine em 48h e ganhe onboarding premium sem custo."
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Texto da prova social
            </label>
            <textarea
              value={state.socialProofText || ''}
              onChange={(e) => setState((prev) => ({ ...prev, socialProofText: e.target.value }))}
              rows={2}
              placeholder="Ex.: Restaurantes que ativam no primeiro dia costumam receber os primeiros pedidos mais rápido."
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              SLA de contacto inicial (minutos)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={state.contactSlaMinutes}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  contactSlaMinutes: Math.max(1, Math.min(120, Number(e.target.value || 5))),
                }))
              }
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Evolution API URL (opcional)
            </label>
            <input
              value={state.botApiUrl}
              onChange={(e) => setState((prev) => ({ ...prev, botApiUrl: e.target.value }))}
              placeholder="http://127.0.0.1:8860"
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Usa a mesma <strong>Evolution API</strong> dos tenants (porta <strong>8860</strong> na VPS).
              Instância separada só para o comercial. URLs antigas (:3002 / :3300) são ignoradas ao salvar.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-2">
              Client ID: {state.clientIdConfigured ? 'configurado' : 'não configurado'}
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-2">
              API Key: {state.apiKeyConfigured ? 'configurada' : 'não configurada'}
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 col-span-2">
              Status atual: <strong>{statusLabel}</strong>
              {!isConnectedStatus(state.sessionStatus) && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                  O agente só envia resposta com WhatsApp <strong>conectado</strong> (Conectar + escanear QR).
                </p>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-2">
            Canal e agente autônomo salvam ao marcar. Demais opções use &quot;Salvar configuração&quot;. Qualquer número que
            mandar mensagem no comercial recebe resposta (não precisa estar só no funil).
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={saveConfig}
              className="rounded-xl bg-blue-600 text-white text-sm font-semibold px-4 py-2 hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Salvando…' : 'Salvar configuração'}
            </button>
            <button
              type="button"
              disabled={!!workingAction}
              onClick={() => runAction('connect')}
              className="rounded-xl border border-emerald-300 text-emerald-700 text-sm font-semibold px-4 py-2 hover:bg-emerald-50 disabled:opacity-60"
            >
              {workingAction === 'connect' ? 'Conectando…' : 'Conectar (gerar QR)'}
            </button>
            <button
              type="button"
              disabled={!!workingAction}
              onClick={() => runAction('refresh')}
              className="rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
            >
              {workingAction === 'refresh' ? 'Atualizando…' : 'Atualizar status'}
            </button>
            <button
              type="button"
              disabled={!!workingAction}
              onClick={() => runAction('disconnect')}
              className="rounded-xl border border-red-300 text-red-700 text-sm font-semibold px-4 py-2 hover:bg-red-50 disabled:opacity-60"
            >
              {workingAction === 'disconnect' ? 'Desconectando…' : 'Desconectar'}
            </button>
            <button
              type="button"
              disabled={runningAutomation}
              onClick={runAutomationNow}
              className="rounded-xl border border-indigo-300 text-indigo-700 text-sm font-semibold px-4 py-2 hover:bg-indigo-50 disabled:opacity-60"
            >
              {runningAutomation ? 'Executando…' : 'Rodar automação agora'}
            </button>
          </div>

          {displayQr ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              <p className="text-xs font-semibold text-slate-500 mb-1">
                {qrHint || 'Escaneie com o WhatsApp do time comercial:'}
              </p>
              {qrSecondsLeft != null && qrSecondsLeft > 0 ? (
                <p className="text-[11px] text-slate-400 mb-2">
                  QR válido por mais ~{qrSecondsLeft}s (renova automaticamente depois).
                </p>
              ) : null}
              <img
                src={displayQr}
                alt="QR Code WhatsApp Comercial"
                className="h-56 w-56 rounded-lg border border-slate-200 bg-white p-2"
              />
            </div>
          ) : null}

          {state.updatedAt ? (
            <p className="text-xs text-slate-500">
              Última atualização: {new Date(state.updatedAt).toLocaleString('pt-BR')}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}
