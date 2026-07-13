'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Headphones, Settings, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT } from '@/lib/tenant/panel-attention-events'
import { playNewOrderArrivalAlert } from '@/lib/tenant/order-alert-audio'

const ORDER_ALERT_SOUND_VOLUME_KEY = 'idelivery-order-alert-sound-volume'
/** Mute só para alertas WhatsApp (handoff / equipe); independente do alerta de pedido novo. */
const WA_PANEL_ATTENTION_SOUND_MUTE_KEY = 'idelivery-wa-panel-attention-sound-muted'
const REPEAT_MS = 12_000
const AUTO_DISMISS_MS = 55_000

const WA_PANEL_KINDS = new Set(['whatsapp_human_handoff', 'whatsapp_extra_request', 'whatsapp_cancel_request'])

type WaPanelSignal = {
  id: string
  kind?: string | null
  contactId?: string | null
  summary?: string | null
}

type QueuedHandoff = {
  id: string
  kind: string
  contactId: string | null
  summary: string | null
  customerLabel: string | null
}

function kindLabel(kind: string): string {
  if (kind === 'whatsapp_cancel_request') return 'Cliente pediu cancelamento (WhatsApp)'
  if (kind === 'whatsapp_extra_request') return 'Pedido — extras / observação (WhatsApp)'
  return 'Cliente pediu atendimento humano (WhatsApp)'
}

function parseCancelPanelSummary(summary: string | null): { customerLabel: string | null; message: string | null } {
  if (!summary) return { customerLabel: null, message: null }
  const idx = summary.indexOf('::')
  if (idx === -1) return { customerLabel: null, message: summary }
  const customerLabel = summary.slice(0, idx).trim() || null
  const message = summary.slice(idx + 2).trim() || null
  return { customerLabel, message }
}

export function WhatsAppHandoffAttentionBanner() {
  const [queue, setQueue] = useState<QueuedHandoff[]>([])
  const queueRef = useRef<QueuedHandoff[]>([])
  const audioContextRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  const ensureCtx = useCallback(async (): Promise<AudioContext | null> => {
    if (typeof window === 'undefined') return null
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!audioContextRef.current) {
      audioContextRef.current = new Ctx()
    }
    const ctx = audioContextRef.current
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume()
      } catch {
        /* */
      }
    }
    return ctx
  }, [])

  useEffect(() => {
    const onHandoff = (ev: Event) => {
      const signals = (ev as CustomEvent<{ signals?: WaPanelSignal[] }>).detail?.signals
      if (!Array.isArray(signals) || signals.length === 0) return
      setQueue((prev) => {
        const next = [...prev]
        for (const s of signals) {
          if (!s?.id) continue
          if (!s.kind || !WA_PANEL_KINDS.has(s.kind)) continue
          if (next.some((x) => x.id === s.id)) continue
          const summary = s.summary?.trim() || null
          const parsed =
            s.kind === 'whatsapp_cancel_request'
              ? parseCancelPanelSummary(summary)
              : { customerLabel: null, message: summary }
          next.push({
            id: s.id,
            kind: String(s.kind),
            contactId: s.contactId?.trim() || null,
            summary: parsed.message ?? summary,
            customerLabel: parsed.customerLabel,
          })
        }
        return next
      })
    }
    window.addEventListener(PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT, onHandoff as EventListener)
    return () => window.removeEventListener(PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT, onHandoff as EventListener)
  }, [])

  const queueKey = queue.map((q) => q.id).join('|')

  useEffect(() => {
    if (!queueKey) return
    let stopped = false
    const tick = async () => {
      if (stopped || queueRef.current.length === 0) return
      if (typeof window === 'undefined') return
      if (window.localStorage.getItem(WA_PANEL_ATTENTION_SOUND_MUTE_KEY) === '1') return
      const rawVol = Number(window.localStorage.getItem(ORDER_ALERT_SOUND_VOLUME_KEY) || '1')
      const vol = Math.max(1, Math.min(4, Number.isFinite(rawVol) ? rawVol : 1))
      try {
        const ctx = await ensureCtx()
        if (ctx && !stopped) await playNewOrderArrivalAlert(ctx, vol)
      } catch {
        /* melhor esforço */
      }
    }
    void tick()
    const id = window.setInterval(() => void tick(), REPEAT_MS)
    return () => {
      stopped = true
      window.clearInterval(id)
    }
  }, [queueKey, ensureCtx])

  const dismissOne = useCallback(() => {
    setQueue((prev) => prev.slice(1))
  }, [])

  const dismissAll = useCallback(() => setQueue([]), [])

  const current = queue[0] ?? null

  useEffect(() => {
    if (!current) return
    const t = window.setTimeout(() => {
      dismissOne()
    }, AUTO_DISMISS_MS)
    return () => window.clearTimeout(t)
  }, [current?.id, dismissOne])

  if (!current) return null

  const isCancel = current.kind === 'whatsapp_cancel_request'
  const displayName = current.customerLabel || current.contactId

  return (
    <div
      className={
        isCancel
          ? 'fixed left-0 right-0 top-14 z-[92] border-b border-red-600/60 bg-red-600 px-3 py-2.5 text-red-50 shadow-lg lg:top-0'
          : 'fixed left-0 right-0 top-14 z-[92] border-b border-amber-500/50 bg-amber-500 px-3 py-2.5 text-amber-950 shadow-lg lg:top-0'
      }
      role="alert"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex min-w-0 items-start gap-2">
          {isCancel ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          ) : (
            <Headphones className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{kindLabel(current.kind)}</p>
            {displayName ? (
              <p className="mt-0.5 truncate text-sm">
                {isCancel ? (
                  <span className="font-bold text-red-950">{displayName}</span>
                ) : (
                  <>
                    Contato: <span className="font-mono">{displayName}</span>
                  </>
                )}
              </p>
            ) : null}
            {current.summary ? (
              <p className={`mt-1 line-clamp-2 text-xs ${isCancel ? 'text-red-100/95' : 'opacity-95'}`}>
                {'"'}
                {current.summary}
                {'"'}
              </p>
            ) : null}
            {queue.length > 1 ? (
              <p className={`mt-1 text-[11px] font-medium ${isCancel ? 'text-red-100/90' : 'opacity-90'}`}>
                +{queue.length - 1} outro(s) na fila
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          <Link
            href="/atendimento/configuracoes"
            className={
              isCancel
                ? 'inline-flex h-8 items-center justify-center rounded-md bg-red-950 px-3 text-sm font-medium text-red-50 hover:bg-black'
                : 'inline-flex h-8 items-center justify-center rounded-md bg-amber-950 px-3 text-sm font-medium text-amber-50 hover:bg-black'
            }
          >
            <Settings className="mr-1.5 h-4 w-4" />
            Config. WhatsApp
          </Link>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={
              isCancel
                ? 'h-8 border-red-950/40 bg-red-500/30 text-red-50 hover:bg-red-500/50'
                : 'h-8 border-amber-950/40 bg-amber-400/30 text-amber-950 hover:bg-amber-400/50'
            }
            onClick={dismissOne}
          >
            Fechar alerta
          </Button>
          {queue.length > 1 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={
                isCancel ? 'h-8 text-red-50 hover:bg-red-500/40' : 'h-8 text-amber-950 hover:bg-amber-400/40'
              }
              onClick={dismissAll}
            >
              Fechar todos
            </Button>
          ) : null}
          <button
            type="button"
            onClick={dismissOne}
            className={isCancel ? 'rounded p-1 text-red-50 hover:bg-red-500/40' : 'rounded p-1 text-amber-950 hover:bg-amber-400/40'}
            aria-label="Fechar alerta"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  )
}
