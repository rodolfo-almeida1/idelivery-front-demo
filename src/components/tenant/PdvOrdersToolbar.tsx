'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bot,
  FileText,
  PauseCircle,
  Play,
  Plus,
  Search,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DayClosingModal } from '@/components/tenant/DayClosingModal'
import { OrderAlertSound } from '@/components/tenant/OrderAlertSound'
import { TenantNotificationBell } from '@/components/tenant/TenantNotificationBell'
import { toast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'

type Announcement = {
  id: string
  title: string
  message: string
  type: string
}

type Props = {
  tenantId: string
  tenantLogo?: string | null
  announcements?: Announcement[]
  searchTerm: string
  onSearchTermChange: (value: string) => void
  onNewOrder: () => void
}

function defaultResumeLocalInput(minutesAhead = 45): string {
  const d = new Date(Date.now() + minutesAhead * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function PdvOrdersToolbar({
  tenantId,
  tenantLogo = null,
  announcements = [],
  searchTerm,
  onSearchTermChange,
  onNewOrder,
}: Props) {
  const router = useRouter()
  const [pendingSoundCount, setPendingSoundCount] = useState(0)
  const [dayClosingOpen, setDayClosingOpen] = useState(false)
  const [storePaused, setStorePaused] = useState(false)
  const [storePausedUntil, setStorePausedUntil] = useState<string | null>(null)
  const [pauseBusy, setPauseBusy] = useState(false)
  const [showPauseForm, setShowPauseForm] = useState(false)
  const [showHighDemandForm, setShowHighDemandForm] = useState(false)
  const [resumeAtInput, setResumeAtInput] = useState(() => defaultResumeLocalInput(45))
  const [botActive, setBotActive] = useState(true)
  const [botToggleBusy, setBotToggleBusy] = useState(false)
  const [whatsappSessionLinked, setWhatsappSessionLinked] = useState<boolean | null>(null)

  const resumeLabel = useMemo(() => {
    if (!storePausedUntil) return null
    try {
      return new Date(storePausedUntil).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return null
    }
  }, [storePausedUntil])

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/status', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setStorePaused(Boolean(data.tenant?.storePaused))
        setStorePausedUntil(data.tenant?.storePausedUntil ?? null)
      }
    } catch {
      /* best effort */
    }
  }, [])

  const refreshWhatsAppAgentUi = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/settings', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setBotActive(data?.whatsappBotActive !== false)
      const eligible =
        data?.whatsappEnabled === true &&
        Boolean(String(data?.whatsappClientId || '').trim()) &&
        Boolean(String(data?.whatsappBotToken || '').trim())
      if (!eligible) {
        setWhatsappSessionLinked(false)
        return
      }
      const rs = await fetch(`/api/whatsapp/session?checkStatus=true&_=${Date.now()}`, {
        cache: 'no-store',
      })
      if (!rs.ok) {
        setWhatsappSessionLinked(false)
        return
      }
      const j = await rs.json()
      const st = String(j?.data?.status ?? '')
      setWhatsappSessionLinked(
        j?.success === true && (st === 'READY' || st === 'AUTHENTICATED')
      )
    } catch {
      setWhatsappSessionLinked(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
    void refreshWhatsAppAgentUi()
    const loadPending = async () => {
      try {
        const res = await fetch(
          `/api/orders?tenantId=${tenantId}&statuses=PENDING,CONFIRMED&page=1&limit=100`,
          { cache: 'no-store' }
        )
        if (!res.ok) return
        const data = await res.json()
        setPendingSoundCount(Array.isArray(data.orders) ? data.orders.length : 0)
      } catch {
        /* ignore */
      }
    }
    void loadPending()
  }, [tenantId, loadStatus, refreshWhatsAppAgentUi])

  const applyPause = async (resumeAt: Date) => {
    setPauseBusy(true)
    try {
      const res = await fetch('/api/tenant/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storePaused: true,
          storePausedUntil: resumeAt.toISOString(),
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Erro ao pausar loja')
      }
      const data = await res.json()
      setStorePaused(true)
      setStorePausedUntil(data.tenant?.storePausedUntil ?? resumeAt.toISOString())
      setShowPauseForm(false)
      setShowHighDemandForm(false)
      toast({
        title: 'Loja pausada',
        description: `Retorno previsto: ${resumeAt.toLocaleString('pt-BR')}`,
      })
      router.refresh()
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível pausar a loja.',
        variant: 'destructive',
      })
    } finally {
      setPauseBusy(false)
    }
  }

  const handleResume = async () => {
    setPauseBusy(true)
    try {
      const res = await fetch('/api/tenant/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storePaused: false }),
      })
      if (!res.ok) throw new Error('Erro')
      setStorePaused(false)
      setStorePausedUntil(null)
      toast({ title: 'Loja reativada' })
      router.refresh()
    } catch {
      toast({ title: 'Erro ao reativar', variant: 'destructive' })
    } finally {
      setPauseBusy(false)
    }
  }

  const toggleBotActive = async () => {
    if (botToggleBusy) return
    const next = !botActive
    setBotToggleBusy(true)
    try {
      const res = await fetch('/api/tenant/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappBotActive: next }),
      })
      if (res.ok) {
        setBotActive(next)
        void refreshWhatsAppAgentUi()
      }
    } finally {
      setBotToggleBusy(false)
    }
  }

  const outlineAction =
    'shrink-0 justify-center rounded-lg border-2 border-blue-200 bg-white text-xs font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:bg-gray-900 dark:text-blue-300 dark:hover:bg-blue-950/40 max-lg:h-10 max-lg:w-10 max-lg:p-0 lg:h-9 lg:min-h-9 lg:w-auto lg:px-3 lg:py-0'
  const outlineActionLabel = 'hidden lg:inline'

  return (
    <>
      <div className="mb-4 min-w-0 space-y-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 w-full flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={searchTerm}
              onChange={(e) => onSearchTermChange(e.target.value)}
              placeholder="Buscar (Nome, Telefone ou Cód...)"
              className="h-10 pl-9"
            />
          </div>
          <div className="flex min-w-0 w-full items-center gap-2 max-lg:flex-nowrap lg:w-auto lg:flex-wrap lg:justify-end lg:gap-2">
              {storePaused ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={outlineAction}
                  disabled={pauseBusy}
                  title="Reabrir loja"
                  aria-label="Reabrir loja"
                  onClick={handleResume}
                >
                  <Play className="h-4 w-4 lg:mr-1.5 lg:h-3.5 lg:w-3.5" />
                  <span className={outlineActionLabel}>Reabrir loja</span>
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={outlineAction}
                    disabled={pauseBusy}
                    title="Pausar loja"
                    aria-label="Pausar loja"
                    onClick={() => {
                      setResumeAtInput(defaultResumeLocalInput(60))
                      setShowPauseForm((v) => !v)
                      setShowHighDemandForm(false)
                    }}
                  >
                    <PauseCircle className="h-4 w-4 lg:mr-1.5 lg:h-3.5 lg:w-3.5" />
                    <span className={outlineActionLabel}>Pausar loja</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={outlineAction}
                    disabled={pauseBusy}
                    title="Informar alta demanda"
                    aria-label="Informar alta demanda"
                    onClick={() => {
                      setResumeAtInput(defaultResumeLocalInput(45))
                      setShowHighDemandForm((v) => !v)
                      setShowPauseForm(false)
                    }}
                  >
                    <TrendingUp className="h-4 w-4 lg:mr-1.5 lg:h-3.5 lg:w-3.5" />
                    <span className={outlineActionLabel}>Informar alta demanda</span>
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={outlineAction}
                title="Abrir relatório diário"
                aria-label="Abrir relatório diário"
                onClick={() => setDayClosingOpen(true)}
              >
                <FileText className="h-4 w-4 lg:mr-1.5 lg:h-3.5 lg:w-3.5" />
                <span className={outlineActionLabel}>Abrir relatório diário</span>
              </Button>
              {whatsappSessionLinked === true ? (
                <button
                  type="button"
                  onClick={toggleBotActive}
                  disabled={botToggleBusy}
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border shadow-sm lg:hidden',
                    botActive
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-red-300 bg-red-50 text-red-700'
                  )}
                  title={botActive ? 'Agente WhatsApp ativo' : 'Agente WhatsApp pausado'}
                >
                  <Bot className="h-4 w-4" />
                </button>
              ) : null}
              <div className="flex min-w-0 flex-1 items-center gap-2 lg:hidden">
                <OrderAlertSound
                  variant="icon"
                  toolbarEmbed
                  count={pendingSoundCount}
                  tenantId={tenantId}
                />
                <TenantNotificationBell
                  announcements={announcements}
                  layout="inline"
                  buttonClassName="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-800 shadow-sm transition hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800"
                />
                <Button
                  type="button"
                  size="sm"
                  className={cn(
                    'h-10 min-w-0 flex-1 justify-center rounded-lg px-3 text-xs font-semibold',
                    tenantPanelAccent.btnPrimary
                  )}
                  onClick={onNewOrder}
                >
                  <Plus className="mr-1 h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Novo pedido</span>
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                className={cn(
                  'hidden h-9 shrink-0 justify-center rounded-lg px-4 text-xs font-semibold lg:inline-flex lg:min-h-9',
                  tenantPanelAccent.btnPrimary
                )}
                onClick={onNewOrder}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Novo pedido
              </Button>
              <div className="hidden shrink-0 items-center gap-2 lg:flex">
                <OrderAlertSound
                  variant="icon"
                  count={pendingSoundCount}
                  tenantId={tenantId}
                />
                {whatsappSessionLinked === true ? (
                  <button
                    type="button"
                    onClick={toggleBotActive}
                    disabled={botToggleBusy}
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border shadow-sm',
                      botActive
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-red-300 bg-red-50 text-red-700'
                    )}
                    title={botActive ? 'Agente WhatsApp ativo' : 'Agente WhatsApp pausado'}
                  >
                    <Bot className="h-4 w-4" />
                  </button>
                ) : null}
                <TenantNotificationBell announcements={announcements} layout="inline" />
              </div>
          </div>
        </div>

        {storePaused && resumeLabel ? (
          <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            Loja pausada até <strong>{resumeLabel}</strong>. O assistente avisa clientes no WhatsApp.
          </p>
        ) : null}

        {(showPauseForm || showHighDemandForm) && !storePaused ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-800 dark:bg-amber-950/30">
            <p className="text-sm text-gray-800 dark:text-gray-200">
              {showHighDemandForm
                ? 'Alta demanda: a loja para de aceitar pedidos novos até o horário abaixo. Clientes no WhatsApp recebem aviso automático.'
                : 'A loja ficará sem aceitar novos pedidos até o horário informado.'}
            </p>
            <div className="mt-2 max-w-xs">
              <Label htmlFor="pdv-resume-at">Volta a atender às</Label>
              <Input
                id="pdv-resume-at"
                type="datetime-local"
                value={resumeAtInput}
                onChange={(e) => setResumeAtInput(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={pauseBusy}
                className="bg-amber-600 hover:bg-amber-700"
                onClick={() => {
                  const resumeAt = new Date(resumeAtInput)
                  if (Number.isNaN(resumeAt.getTime()) || resumeAt.getTime() <= Date.now()) {
                    toast({ title: 'Informe um horário no futuro', variant: 'destructive' })
                    return
                  }
                  void applyPause(resumeAt)
                }}
              >
                Confirmar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setShowPauseForm(false)
                  setShowHighDemandForm(false)
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <DayClosingModal open={dayClosingOpen} onClose={() => setDayClosingOpen(false)} />
    </>
  )
}
