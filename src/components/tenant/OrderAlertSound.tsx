'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import {
  previewOrderAlertSound,
  isOrderAlertAudioContextBlocked,
} from '@/lib/tenant/order-alert-sound-engine'
import {
  playAnalysisReminderAlert,
  playOrderAlertPreview,
} from '@/lib/tenant/order-alert-audio'

interface OrderAlertSoundProps {
  count: number
  variant?: 'default' | 'icon'
  /** Com tenantId, verifica a cada poucos segundos se o pedido saiu de análise e dispara lembrete após 3 min. */
  tenantId?: string
  /** Barra do gestor (mobile): botão 40×40 na fila; volume em popover abaixo. */
  toolbarEmbed?: boolean
}

const ORDER_ALERT_SOUND_KEY = 'idelivery-order-alert-sound-enabled'
const ORDER_ALERT_SOUND_VOLUME_KEY = 'idelivery-order-alert-sound-volume'

/** Mesma regra do painel: "Em análise" = PENDING + CONFIRMED */
const ANALYSIS_STATUSES = new Set(['PENDING', 'CONFIRMED'])
const REMINDER_AFTER_MS = 3 * 60 * 1000
const POLL_MS = 12_000
/** Pedidos mais novos que isso não são “semeados” pelo poll — o SSE toca o alerta inicial. */
const POLL_SEED_MIN_AGE_MS = 12_000
/** Após o último +/− ocultamos o nível & botões até o próximo clique no alerta */
const VOLUME_PANEL_HIDE_DEBOUNCE_MS = 1400

type AnalysisEntry = { openedAt: number; reminderPlayed: boolean }

const iconBaseClass =
  'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border shadow-sm transition'

export function OrderAlertSound({
  count: pendingCount,
  variant = 'default',
  tenantId,
  toolbarEmbed = false,
}: OrderAlertSoundProps) {
  const [enabled, setEnabled] = useState(true)
  const [volumeBoost, setVolumeBoost] = useState(1)
  const [volumePanelVisible, setVolumePanelVisible] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [livePendingCount, setLivePendingCount] = useState(pendingCount)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analysisWatchRef = useRef<Map<string, AnalysisEntry>>(new Map())
  const enabledRef = useRef(false)
  const volumeBoostRef = useRef(1)
  const playingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const volumePanelHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [audioContextLocked, setAudioContextLocked] = useState(false)

  useEffect(() => {
    setLivePendingCount(pendingCount)
  }, [pendingCount])

  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  useEffect(() => {
    volumeBoostRef.current = volumeBoost
  }, [volumeBoost])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const stored = localStorage.getItem(ORDER_ALERT_SOUND_KEY)
    if (stored !== null) {
      setEnabled(stored === '1')
    } else {
      // Padrão novo: alerta ligado para não perder pedido sem perceber.
      localStorage.setItem(ORDER_ALERT_SOUND_KEY, '1')
    }
    const storedVolume = Number(localStorage.getItem(ORDER_ALERT_SOUND_VOLUME_KEY) || '1')
    if (Number.isFinite(storedVolume)) {
      setVolumeBoost(Math.max(1, Math.min(4, storedVolume)))
    }
  }, [])

  const ensureCtx = useCallback(async () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    const ctx = audioContextRef.current
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume()
      } catch {
        /* */
      }
    }
    setAudioContextLocked(ctx.state === 'suspended' || isOrderAlertAudioContextBlocked())
    return ctx
  }, [])

  const markPlaying = useCallback((durationMs: number) => {
    if (playingClearRef.current) {
      clearTimeout(playingClearRef.current)
    }
    setIsPlaying(true)
    playingClearRef.current = setTimeout(() => {
      setIsPlaying(false)
      playingClearRef.current = null
    }, durationMs)
  }, [])

  const playReminder = useCallback(() => {
    void (async () => {
      try {
        const ctx = await ensureCtx()
        if (ctx.state === 'suspended') {
          setAudioContextLocked(true)
          return
        }
        const ms = await playAnalysisReminderAlert(ctx, volumeBoostRef.current)
        markPlaying(ms)
      } catch (error) {
        console.error('Erro ao tocar lembrete de análise:', error)
      }
    })()
  }, [ensureCtx, markPlaying])

  const unlockAudioContext = useCallback(() => {
    void (async () => {
      const ok = await previewOrderAlertSound()
      setAudioContextLocked(!ok && isOrderAlertAudioContextBlocked())
      if (ok) markPlaying(800)
    })()
  }, [markPlaying])

  /** Som de novo pedido: motor global (`OrderAlertSoundBridge`). Aqui só rastreia fila em análise. */
  useRealtimeOrders((newOrder) => {
    const rawStatus = newOrder?.status
    const status =
      typeof rawStatus === 'string'
        ? rawStatus.toUpperCase()
        : String(rawStatus ?? '')
            .toUpperCase()
            .trim()
    if (status && !ANALYSIS_STATUSES.has(status)) return

    const id = String(newOrder?.id || '')
    if (!id) return

    const map = analysisWatchRef.current
    if (map.has(id)) return

    map.set(id, { openedAt: Date.now(), reminderPlayed: false })
    setLivePendingCount((prev) => prev + 1)
  })

  /** Sincroniza pedidos ainda em análise: remove IDs que saíram; lembrete único após 3 min. */
  useEffect(() => {
    if (!enabled || !tenantId) return

    const tick = async () => {
      if (!enabledRef.current || !tenantId) return
      try {
        const res = await fetch(
          `/api/orders?tenantId=${encodeURIComponent(tenantId)}&statuses=PENDING,CONFIRMED&page=1&limit=50`,
          { cache: 'no-store' }
        )
        if (!res.ok) return
        const data = (await res.json()) as { orders?: Array<{ id: string; createdAt: string }> }
        const orders = Array.isArray(data.orders) ? data.orders : []
        const inAnalysis = new Set(orders.map((o) => o.id))

        setLivePendingCount(orders.length)

        const map = analysisWatchRef.current
        const now = Date.now()

        for (const o of orders) {
          if (map.has(o.id)) continue
          const createdMs = new Date(o.createdAt).getTime()
          if (Number.isFinite(createdMs) && now - createdMs >= POLL_SEED_MIN_AGE_MS) {
            map.set(o.id, { openedAt: createdMs, reminderPlayed: false })
          }
        }

        for (const trackedId of [...map.keys()]) {
          if (!inAnalysis.has(trackedId)) {
            map.delete(trackedId)
          }
        }

        let shouldRemind = false
        for (const [id, entry] of [...map.entries()]) {
          if (!inAnalysis.has(id)) continue
          if (entry.reminderPlayed) continue
          if (now - entry.openedAt >= REMINDER_AFTER_MS) {
            entry.reminderPlayed = true
            map.set(id, entry)
            shouldRemind = true
          }
        }
        if (shouldRemind && enabledRef.current) {
          playReminder()
        }
      } catch {
        // ignorar rede
      }
    }

    void tick()
    const id = setInterval(tick, POLL_MS)
    return () => clearInterval(id)
  }, [enabled, tenantId, playReminder])

  useEffect(() => {
    return () => {
      if (playingClearRef.current) {
        clearTimeout(playingClearRef.current)
      }
      if (volumePanelHideTimerRef.current) {
        clearTimeout(volumePanelHideTimerRef.current)
      }
    }
  }, [])

  const clearVolumePanelHideSchedule = () => {
    if (volumePanelHideTimerRef.current) {
      clearTimeout(volumePanelHideTimerRef.current)
      volumePanelHideTimerRef.current = null
    }
  }

  const scheduleVolumePanelHideAfterAdjust = () => {
    clearVolumePanelHideSchedule()
    volumePanelHideTimerRef.current = setTimeout(() => {
      volumePanelHideTimerRef.current = null
      setVolumePanelVisible(false)
    }, VOLUME_PANEL_HIDE_DEBOUNCE_MS)
  }

  /** Ligado/desligado: com som já ativo e painel oculto, abre só o volume; com painel aberto, desliga som. */
  const handleAlertButtonClick = () => {
    if (!enabled) {
      clearVolumePanelHideSchedule()
      setEnabled(true)
      setVolumePanelVisible(true)
      if (typeof window !== 'undefined') {
        localStorage.setItem(ORDER_ALERT_SOUND_KEY, '1')
      }
      void (async () => {
        try {
          const ctx = await ensureCtx()
          const ms = await playOrderAlertPreview(ctx)
          markPlaying(ms)
          if (ctx.state === 'running') setAudioContextLocked(false)
        } catch {
          // ignore
        }
      })()
      return
    }
    if (!volumePanelVisible) {
      clearVolumePanelHideSchedule()
      setVolumePanelVisible(true)
      return
    }
    clearVolumePanelHideSchedule()
    setVolumePanelVisible(false)
    setEnabled(false)
    if (typeof window !== 'undefined') {
      localStorage.setItem(ORDER_ALERT_SOUND_KEY, '0')
    }
  }

  const updateVolumeBoost = (next: number) => {
    const v = Math.max(1, Math.min(4, next))
    setVolumeBoost(v)
    if (typeof window !== 'undefined') {
      localStorage.setItem(ORDER_ALERT_SOUND_VOLUME_KEY, String(v))
    }
    scheduleVolumePanelHideAfterAdjust()
  }

  const audioBlockedBanner =
    audioContextLocked && enabled ? (
      <button
        type="button"
        onClick={() => unlockAudioContext()}
        className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-left text-[11px] font-medium leading-snug text-amber-950 shadow-sm hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-50 dark:hover:bg-amber-900/50 max-w-[18rem]"
      >
        O navegador bloqueou o áudio até haver interação. Toque aqui para liberar o alerta sonoro.
      </button>
    ) : null

  if (variant === 'icon') {
    const iconBtnClass = toolbarEmbed
      ? `${iconBaseClass} h-10 w-10 max-lg:h-10 max-lg:w-10`
      : iconBaseClass

    return (
      <div className={toolbarEmbed ? 'relative shrink-0' : 'flex flex-col items-end gap-1'}>
        {audioBlockedBanner && !toolbarEmbed ? audioBlockedBanner : null}
        {audioBlockedBanner && toolbarEmbed ? (
          <div className="absolute left-0 top-full z-[60] mt-1 max-w-[18rem]">{audioBlockedBanner}</div>
        ) : null}
        <div className={toolbarEmbed ? 'relative flex items-center' : 'flex items-center gap-1'}>
        <button
          type="button"
          onClick={handleAlertButtonClick}
          className={`${iconBtnClass} ${
            enabled
              ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600 dark:border-amber-500 dark:bg-amber-600 dark:hover:bg-amber-700'
              : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-gray-800'
          }`}
          title={
            !enabled
              ? 'Ativar alerta sonoro'
              : volumePanelVisible
                ? 'Desativar alerta sonoro'
                : 'Ajustar volume do alerta'
          }
          aria-label={
            !enabled ? 'Alerta sonoro desligado' : volumePanelVisible ? 'Desativar alerta sonoro' : 'Alerta ativo — abrir ajuste de volume'
          }
        >
          {enabled ? (
            <Volume2 className={`h-4 w-4 shrink-0 ${isPlaying ? 'animate-bounce' : ''}`} />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0" />
          )}
          {enabled && livePendingCount > 0 ? (
            <span className="pointer-events-none absolute right-1 top-1 flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-200 opacity-90" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
          ) : null}
        </button>
        {enabled && volumePanelVisible ? (
          toolbarEmbed ? (
            <div className="absolute right-0 top-full z-[60] mt-1 flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-700 dark:bg-gray-900">
              <button
                type="button"
                onClick={() => updateVolumeBoost(volumeBoost - 0.25)}
                className="h-7 w-7 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                title="Diminuir volume"
              >
                -
              </button>
              <span
                className="min-w-[4.25rem] text-center text-xs font-extrabold tabular-nums text-gray-900 dark:text-gray-100"
                aria-live="polite"
              >
                Vol {volumeBoost.toFixed(2)}x
              </span>
              <button
                type="button"
                onClick={() => updateVolumeBoost(volumeBoost + 0.25)}
                className="h-7 w-7 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                title="Aumentar volume"
              >
                +
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => updateVolumeBoost(volumeBoost - 0.25)}
                className="h-7 w-7 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                title="Diminuir volume"
              >
                -
              </button>
              <span
                className="min-w-[4.25rem] text-center text-xs font-extrabold tabular-nums text-gray-900 dark:text-gray-100"
                aria-live="polite"
              >
                Vol {volumeBoost.toFixed(2)}x
              </span>
              <button
                type="button"
                onClick={() => updateVolumeBoost(volumeBoost + 0.25)}
                className="h-7 w-7 rounded-md border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                title="Aumentar volume"
              >
                +
              </button>
            </>
          )
        ) : null}
      </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {audioBlockedBanner}
      <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={handleAlertButtonClick}
        className={`flex items-center gap-2 min-h-[36px] px-4 rounded-lg border-2 transition-all ${
          enabled
            ? '!bg-amber-500 !border-amber-500 hover:!bg-amber-600 dark:!bg-amber-600 dark:!border-amber-600 dark:hover:!bg-amber-700 !text-white'
            : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
        }`}
        title={
          !enabled ? 'Ativar alerta sonoro' : volumePanelVisible ? 'Desativar alerta sonoro' : 'Ajustar volume do alerta'
        }
      >
        {enabled ? (
          <>
            <Volume2 className={`h-4 w-4 shrink-0 ${isPlaying ? 'animate-bounce' : ''}`} />
            <span className="text-xs font-bold uppercase tracking-wider whitespace-nowrap">Alerta Ativo</span>
          </>
        ) : (
          <>
            <VolumeX className="h-4 w-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider whitespace-nowrap">Alerta Mudo</span>
          </>
        )}
      </Button>

      {enabled && volumePanelVisible && (
        <>
          <button
            type="button"
            onClick={() => updateVolumeBoost(volumeBoost - 0.25)}
            className="h-9 min-w-[2.25rem] rounded-lg border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            title="Diminuir volume"
          >
            -
          </button>
          <span
            className="min-w-[4.75rem] text-center text-sm font-extrabold tabular-nums text-gray-900 dark:text-gray-100"
            aria-live="polite"
          >
            Vol {volumeBoost.toFixed(2)}x
          </span>
          <button
            type="button"
            onClick={() => updateVolumeBoost(volumeBoost + 0.25)}
            className="h-9 min-w-[2.25rem] rounded-lg border border-gray-300 bg-white text-gray-900 text-sm font-bold dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
            title="Aumentar volume"
          >
            +
          </button>
        </>
      )}
      {enabled && livePendingCount > 0 && (
        <span className="flex h-2 w-2 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
        </span>
      )}
    </div>
    </div>
  )
}
