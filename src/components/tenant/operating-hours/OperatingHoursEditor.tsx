'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTenantId } from '@/contexts/TenantContext'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'
import {
  isMinutesWithinSlot,
  parseDailySlots,
  type TimeInterval,
} from '@/lib/operating-hours/period-encoding'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'
import {
  Check,
  Clock,
  Copy,
  Loader2,
  PauseCircle,
  Plus,
  Trash2,
} from 'lucide-react'

/** Ordem de exibição Brendi: segunda → domingo (índice 0 = domingo na API). */
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const

const DAY_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

const DAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

type LocalDaySchedule = {
  isOpen: boolean
  deliveryEnabled: boolean
  pickupEnabled: boolean
  intervals: TimeInterval[]
}

type DaySaveStatus = 'idle' | 'saving' | 'saved' | 'error'

const AUTO_SAVE_DELAY_MS = 700

function newIntervalId() {
  return `iv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

type IntervalRow = TimeInterval & { id: string }

function buildDefaultDay(): LocalDaySchedule {
  return {
    isOpen: false,
    deliveryEnabled: true,
    pickupEnabled: true,
    intervals: [],
  }
}

function withIds(intervals: TimeInterval[]): IntervalRow[] {
  return intervals.map((i) => ({ ...i, id: newIntervalId() }))
}

function stripIds(rows: IntervalRow[]): TimeInterval[] {
  return rows.map(({ openTime, closeTime }) => ({ openTime, closeTime }))
}

function validateDay(day: LocalDaySchedule): string | null {
  if (!day.isOpen) return null
  if (day.intervals.length === 0) {
    return 'Adicione ao menos um horário ou marque o dia como fechado.'
  }
  for (const iv of day.intervals) {
    if (!iv.openTime || !iv.closeTime) {
      return 'Preencha abertura e fechamento em cada intervalo.'
    }
  }
  if (!day.deliveryEnabled && !day.pickupEnabled) {
    return 'Marque Delivery ou Retirada para o dia ficar aberto.'
  }
  return null
}

function defaultResumeLocalInput(minutesAhead: number) {
  const d = new Date(Date.now() + minutesAhead * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function OperatingHoursEditor() {
  const tenantId = useTenantId()
  const [loading, setLoading] = useState(true)
  const [localHours, setLocalHours] = useState<Record<number, LocalDaySchedule>>({})
  const [intervalIds, setIntervalIds] = useState<Record<number, IntervalRow[]>>({})
  const [dayStatus, setDayStatus] = useState<Record<number, DaySaveStatus>>({})
  const [storePaused, setStorePaused] = useState(false)
  const [storePausedUntil, setStorePausedUntil] = useState<string | null>(null)
  const [showPauseModal, setShowPauseModal] = useState(false)
  const [pauseBusy, setPauseBusy] = useState(false)
  const [resumeAtInput, setResumeAtInput] = useState(() => defaultResumeLocalInput(60))
  const [nowLabel, setNowLabel] = useState('')
  const [hoursOpenNow, setHoursOpenNow] = useState<boolean | null>(null)

  const hydratedRef = useRef(false)
  const saveTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({})
  const savedFadeTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({})

  const hasPendingSave = useMemo(
    () => Object.values(dayStatus).some((s) => s === 'saving'),
    [dayStatus]
  )

  const refreshClock = useCallback(() => {
    const brasilia = new Date(
      new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })
    )
    setNowLabel(
      brasilia.toLocaleString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    )
  }, [])

  const loadStoreStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/tenant/settings', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setStorePaused(Boolean(data.storePaused))
      setStorePausedUntil(data.storePausedUntil ?? null)
    } catch {
      /* ignore */
    }
  }, [])

  const loadOperatingHours = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/operating-hours')
      if (!response.ok) throw new Error('fetch failed')
      const data = await response.json()
      const converted = (data.hours || []) as Array<{
        dayOfWeek: number
        isOpen: boolean
        deliveryEnabled?: boolean
        pickupEnabled?: boolean
        intervals?: TimeInterval[]
        openTime?: string | null
        closeTime?: string | null
        openTime2?: string | null
        closeTime2?: string | null
      }>

      const localState: Record<number, LocalDaySchedule> = {}
      const idsState: Record<number, IntervalRow[]> = {}

      for (const dayIndex of WEEKDAY_ORDER) {
        const row = converted.find((h) => h.dayOfWeek === dayIndex)
        let intervals: TimeInterval[] = row?.intervals ?? []
        if (intervals.length === 0 && row?.openTime && row?.closeTime) {
          intervals = [{ openTime: row.openTime, closeTime: row.closeTime }]
          if (row.openTime2 && row.closeTime2) {
            intervals.push({ openTime: row.openTime2, closeTime: row.closeTime2 })
          }
        }
        localState[dayIndex] = {
          isOpen: row?.isOpen ?? false,
          deliveryEnabled: row?.deliveryEnabled ?? true,
          pickupEnabled: row?.pickupEnabled ?? true,
          intervals,
        }
        idsState[dayIndex] = withIds(intervals)
      }

      setLocalHours(localState)
      setIntervalIds(idsState)
      setDayStatus({})
    } catch {
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar os horários',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      hydratedRef.current = true
    }
  }, [])

  useEffect(() => {
    if (!tenantId) {
      setLoading(false)
      return
    }
    hydratedRef.current = false
    void loadOperatingHours()
    void loadStoreStatus()
  }, [tenantId, loadOperatingHours, loadStoreStatus])

  useEffect(() => {
    refreshClock()
    const t = setInterval(refreshClock, 30_000)
    return () => clearInterval(t)
  }, [refreshClock])

  useEffect(() => {
    const brasilia = new Date(
      new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })
    )
    const dayIndex = brasilia.getDay()
    const nowMinutes = brasilia.getHours() * 60 + brasilia.getMinutes()
    const day = localHours[dayIndex]
    if (!day?.isOpen || day.intervals.length === 0) {
      setHoursOpenNow(false)
      return
    }
    const openTime = day.intervals.map((i) => i.openTime).join('|')
    const closeTime = day.intervals.map((i) => i.closeTime).join('|')
    const slots = parseDailySlots(openTime, closeTime)
    setHoursOpenNow(slots.some((slot) => isMinutesWithinSlot(nowMinutes, slot)))
  }, [localHours, nowLabel])

  useEffect(() => {
    return () => {
      Object.values(saveTimersRef.current).forEach(clearTimeout)
      Object.values(savedFadeTimersRef.current).forEach(clearTimeout)
    }
  }, [])

  const persistDay = useCallback(async (dayOfWeek: number, dayData: LocalDaySchedule) => {
    const validationError = validateDay(dayData)
    if (validationError) {
      setDayStatus((prev) => ({ ...prev, [dayOfWeek]: 'error' }))
      toast({ title: 'Horário incompleto', description: validationError, variant: 'destructive' })
      return false
    }

    setDayStatus((prev) => ({ ...prev, [dayOfWeek]: 'saving' }))

    try {
      const payload = {
        dayOfWeek,
        isOpen: dayData.isOpen,
        deliveryEnabled: dayData.isOpen ? dayData.deliveryEnabled : false,
        pickupEnabled: dayData.isOpen ? dayData.pickupEnabled : false,
        intervals: dayData.isOpen ? dayData.intervals : [],
      }

      const response = await fetch('/api/operating-hours', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Não foi possível salvar')
      }

      setDayStatus((prev) => ({ ...prev, [dayOfWeek]: 'saved' }))
      if (savedFadeTimersRef.current[dayOfWeek]) {
        clearTimeout(savedFadeTimersRef.current[dayOfWeek])
      }
      savedFadeTimersRef.current[dayOfWeek] = setTimeout(() => {
        setDayStatus((prev) =>
          prev[dayOfWeek] === 'saved' ? { ...prev, [dayOfWeek]: 'idle' } : prev
        )
      }, 2000)
      return true
    } catch (error) {
      setDayStatus((prev) => ({ ...prev, [dayOfWeek]: 'error' }))
      toast({
        title: 'Erro ao salvar',
        description: error instanceof Error ? error.message : 'Tente novamente.',
        variant: 'destructive',
      })
      return false
    }
  }, [])

  const scheduleAutoSave = useCallback(
    (dayOfWeek: number, dayData: LocalDaySchedule, immediate = false) => {
      if (!hydratedRef.current) return
      if (saveTimersRef.current[dayOfWeek]) clearTimeout(saveTimersRef.current[dayOfWeek])
      const run = () => void persistDay(dayOfWeek, dayData)
      if (immediate) {
        run()
        return
      }
      saveTimersRef.current[dayOfWeek] = setTimeout(run, AUTO_SAVE_DELAY_MS)
    },
    [persistDay]
  )

  const commitDay = useCallback(
    (dayOfWeek: number, updater: (prev: LocalDaySchedule) => LocalDaySchedule, immediate = false) => {
      setLocalHours((prev) => {
        const current = prev[dayOfWeek] ?? buildDefaultDay()
        const nextDay = updater(current)
        const next = { ...prev, [dayOfWeek]: nextDay }
        if (hydratedRef.current) scheduleAutoSave(dayOfWeek, nextDay, immediate)
        return next
      })
    },
    [scheduleAutoSave]
  )

  const syncIntervals = (dayOfWeek: number, rows: IntervalRow[], immediate = false) => {
    setIntervalIds((prev) => ({ ...prev, [dayOfWeek]: rows }))
    commitDay(
      dayOfWeek,
      (d) => ({
        ...d,
        intervals: stripIds(rows),
        isOpen: rows.length > 0 ? true : d.isOpen,
      }),
      immediate
    )
  }

  const addInterval = (dayOfWeek: number) => {
    const rows = intervalIds[dayOfWeek] ?? []
    const next: IntervalRow[] = [
      ...rows,
      { id: newIntervalId(), openTime: '08:00', closeTime: '18:00' },
    ]
    setIntervalIds((prev) => ({ ...prev, [dayOfWeek]: next }))
    commitDay(
      dayOfWeek,
      (d) => ({
        ...d,
        isOpen: true,
        intervals: stripIds(next),
      }),
      false
    )
  }

  const updateInterval = (
    dayOfWeek: number,
    intervalId: string,
    field: 'openTime' | 'closeTime',
    value: string
  ) => {
    const rows = (intervalIds[dayOfWeek] ?? []).map((r) =>
      r.id === intervalId ? { ...r, [field]: value } : r
    )
    syncIntervals(dayOfWeek, rows)
  }

  const removeInterval = (dayOfWeek: number, intervalId: string) => {
    const rows = (intervalIds[dayOfWeek] ?? []).filter((r) => r.id !== intervalId)
    if (rows.length === 0) {
      setIntervalIds((prev) => ({ ...prev, [dayOfWeek]: [] }))
      commitDay(
        dayOfWeek,
        (d) => ({ ...d, isOpen: false, intervals: [] }),
        true
      )
      return
    }
    syncIntervals(dayOfWeek, rows)
  }

  const copyFromPreviousDay = (dayOfWeek: number) => {
    const orderIndex = WEEKDAY_ORDER.findIndex((d) => d === dayOfWeek)
    if (orderIndex <= 0) return
    const sourceDay = WEEKDAY_ORDER[orderIndex - 1]
    const source = localHours[sourceDay]
    if (!source) return
    const copied = withIds(source.intervals.map((i) => ({ ...i })))
    setIntervalIds((prev) => ({ ...prev, [dayOfWeek]: copied }))
    commitDay(
      dayOfWeek,
      () => ({
        isOpen: source.isOpen,
        deliveryEnabled: source.deliveryEnabled,
        pickupEnabled: source.pickupEnabled,
        intervals: source.intervals.map((i) => ({ ...i })),
      }),
      true
    )
    toast({
      title: 'Horário copiado',
      description: `Mesmo horário de ${DAY_LABELS[sourceDay]}.`,
    })
  }

  const saveAllNow = () => {
    WEEKDAY_ORDER.forEach((day) => {
      const data = localHours[day]
      if (data) void persistDay(day, data)
    })
  }

  const applyPause = async () => {
    const resumeAt = new Date(resumeAtInput)
    if (Number.isNaN(resumeAt.getTime()) || resumeAt.getTime() <= Date.now()) {
      toast({ title: 'Informe um horário no futuro', variant: 'destructive' })
      return
    }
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
      if (!res.ok) throw new Error('Erro ao pausar')
      const data = await res.json()
      setStorePaused(true)
      setStorePausedUntil(data.tenant?.storePausedUntil ?? resumeAt.toISOString())
      setShowPauseModal(false)
      toast({ title: 'Pausa agendada', description: `Até ${resumeAt.toLocaleString('pt-BR')}` })
    } catch {
      toast({ title: 'Erro ao agendar pausa', variant: 'destructive' })
    } finally {
      setPauseBusy(false)
    }
  }

  const storeOpenLabel = storePaused
    ? 'Loja pausada'
    : hoursOpenNow
      ? 'Loja aberta'
      : hoursOpenNow === false
        ? 'Loja fechada'
        : 'Consultando…'

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!tenantId) {
    return <p className="text-gray-500">Sessão inválida.</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Horários de funcionamento
          </h2>
          <p className="mt-1 max-w-xl text-sm text-gray-600 dark:text-gray-400">
            Defina os horários em que sua loja aceita pedidos. Você pode adicionar quantos intervalos
            quiser em cada dia.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl"
            onClick={() => {
              setResumeAtInput(defaultResumeLocalInput(60))
              setShowPauseModal(true)
            }}
          >
            <PauseCircle className="mr-1.5 h-4 w-4" />
            Agendar pausa
          </Button>
          <Button
            type="button"
            size="sm"
            className={cn('rounded-xl', tenantPanelAccent.btnPrimary)}
            disabled={hasPendingSave}
            onClick={saveAllNow}
          >
            {hasPendingSave ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Salvando…
              </>
            ) : (
              'Salvar'
            )}
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/80 px-4 py-3 dark:border-blue-900/50 dark:bg-blue-950/30 sm:px-5 sm:py-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-950 dark:text-blue-100">
              Horário atual na loja
            </p>
            <span
              className={cn(
                'mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold',
                storePaused
                  ? 'bg-amber-500 text-white'
                  : hoursOpenNow
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-500 text-white'
              )}
            >
              {storeOpenLabel}
            </span>
            {storePaused && storePausedUntil ? (
              <p className="mt-2 text-xs text-blue-900/80 dark:text-blue-200/80">
                Pausa até{' '}
                {new Date(storePausedUntil).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2 text-sm text-blue-900 dark:text-blue-100">
            <Clock className="h-4 w-4 shrink-0 opacity-70" />
            <span className="capitalize">{nowLabel}</span>
          </div>
        </div>
      </div>

      <div className="divide-y divide-gray-200/80 rounded-2xl border border-gray-200/80 bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-900/40">
        {WEEKDAY_ORDER.map((dayIndex, orderPos) => {
          const dayData = localHours[dayIndex] ?? buildDefaultDay()
          const rows = intervalIds[dayIndex] ?? []
          const isClosed = !dayData.isOpen || rows.length === 0
          const status = dayStatus[dayIndex] ?? 'idle'
          const prevDay = orderPos > 0 ? WEEKDAY_ORDER[orderPos - 1] : null

          return (
            <div
              key={dayIndex}
              className="flex flex-col gap-4 px-4 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6"
            >
              <div className="min-w-[140px] shrink-0">
                <p className="font-semibold text-gray-900 dark:text-white">{DAY_LABELS[dayIndex]}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {isClosed ? 'Fechado' : `${rows.length} intervalo${rows.length === 1 ? '' : 's'}`}
                </p>
                {status === 'saving' ? (
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-blue-600">
                    <Loader2 className="h-3 w-3 animate-spin" /> Salvando…
                  </p>
                ) : status === 'saved' ? (
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-emerald-600">
                    <Check className="h-3 w-3" /> Salvo
                  </p>
                ) : null}
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                {isClosed ? (
                  <button
                    type="button"
                    onClick={() => addInterval(dayIndex)}
                    className="flex w-full max-w-md items-center justify-center gap-2 rounded-xl border border-dashed border-blue-400/70 px-4 py-3 text-sm font-medium text-blue-600 transition-colors hover:border-blue-500 hover:bg-blue-50/50 dark:border-blue-600 dark:text-blue-400 dark:hover:bg-blue-950/30"
                  >
                    <Plus className="h-4 w-4" />
                    Adicionar horário
                  </button>
                ) : (
                  <>
                    {rows.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center gap-2 sm:gap-3"
                      >
                        <Input
                          type="time"
                          value={row.openTime}
                          onChange={(e) =>
                            updateInterval(dayIndex, row.id, 'openTime', e.target.value)
                          }
                          className="h-10 w-[7.5rem] rounded-xl"
                        />
                        <span className="text-sm text-gray-500">às</span>
                        <Input
                          type="time"
                          value={row.closeTime}
                          onChange={(e) =>
                            updateInterval(dayIndex, row.id, 'closeTime', e.target.value)
                          }
                          className="h-10 w-[7.5rem] rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={() => removeInterval(dayIndex, row.id)}
                          className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                          aria-label="Remover intervalo"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addInterval(dayIndex)}
                      className="flex items-center gap-2 rounded-xl border border-dashed border-blue-400/70 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50/50 dark:text-blue-400 dark:hover:bg-blue-950/30"
                    >
                      <Plus className="h-4 w-4" />
                      Adicionar intervalo
                    </button>
                    <div className="flex flex-wrap gap-4 pt-1">
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                        <input
                          type="checkbox"
                          checked={dayData.deliveryEnabled}
                          onChange={(e) =>
                            commitDay(
                              dayIndex,
                              (d) => ({ ...d, deliveryEnabled: e.target.checked }),
                              true
                            )
                          }
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        Delivery
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                        <input
                          type="checkbox"
                          checked={dayData.pickupEnabled}
                          onChange={(e) =>
                            commitDay(
                              dayIndex,
                              (d) => ({ ...d, pickupEnabled: e.target.checked }),
                              true
                            )
                          }
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        Retirada
                      </label>
                    </div>
                  </>
                )}
              </div>

              {prevDay != null ? (
                <button
                  type="button"
                  onClick={() => copyFromPreviousDay(dayIndex)}
                  className="flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition-colors hover:border-blue-200 hover:bg-blue-50/50 dark:border-gray-600 dark:text-gray-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Igual a {DAY_SHORT[prevDay]}
                </button>
              ) : (
                <div className="hidden w-[7.5rem] shrink-0 sm:block" aria-hidden />
              )}
            </div>
          )
        })}
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        Alterações são salvas automaticamente após editar. Use &quot;Igual a…&quot; para copiar o dia
        anterior.
      </p>

      {showPauseModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl dark:border-gray-700 dark:bg-gray-900"
            role="dialog"
            aria-labelledby="pause-title"
          >
            <h3 id="pause-title" className="text-lg font-semibold text-gray-900 dark:text-white">
              Agendar pausa
            </h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              A loja deixa de aceitar novos pedidos até o horário informado. Clientes no WhatsApp
              recebem aviso automático.
            </p>
            <div className="mt-4">
              <Label htmlFor="resume-at">Volta a atender às</Label>
              <Input
                id="resume-at"
                type="datetime-local"
                value={resumeAtInput}
                onChange={(e) => setResumeAtInput(e.target.value)}
                className="mt-1"
              />
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowPauseModal(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                className={tenantPanelAccent.btnPrimary}
                disabled={pauseBusy}
                onClick={() => void applyPause()}
              >
                {pauseBusy ? 'Agendando…' : 'Confirmar pausa'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
