/**
 * Motor único de alerta sonoro de pedidos (painel do lojista).
 * Garante: sempre toca em pedido novo; uma rajada de vários pedidos = um toque.
 */

import { playNewOrderArrivalAlert } from '@/lib/tenant/order-alert-audio'
import {
  MESA_QR_PLAY_SOUND_EVENT,
  NEW_ORDER_PLAY_SOUND_EVENT,
  type NewOrderPlaySoundEventDetail,
} from '@/lib/tenant/panel-attention-events'

const ORDER_ALERT_SOUND_KEY = 'idelivery-order-alert-sound-enabled'
const ORDER_ALERT_SOUND_VOLUME_KEY = 'idelivery-order-alert-sound-volume'

/** Mesmo pedido por caminhos diferentes (SSE + panel_attention) — evita bip duplo. */
const ORDER_ID_DEDUPE_MS = 3200
/** Vários pedidos no mesmo lote SSE — um bip só. */
const BATCH_DEDUPE_MS = 1400
/** Mesa / salão — evita rajada duplicada. */
const MESA_DEDUPE_MS = 2500

const playedOrderAt = new Map<string, number>()
let lastBatchKey = ''
let lastBatchAt = 0
let lastMesaKey = ''
let lastMesaAt = 0

let audioContext: AudioContext | null = null
let bridgeStarted = false

function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false
  const stored = window.localStorage.getItem(ORDER_ALERT_SOUND_KEY)
  if (stored === null) return true
  return stored === '1'
}

function readVolumeBoost(): number {
  if (typeof window === 'undefined') return 1
  const raw = Number(window.localStorage.getItem(ORDER_ALERT_SOUND_VOLUME_KEY) || '1')
  if (!Number.isFinite(raw)) return 1
  return Math.max(1, Math.min(4, raw))
}

async function ensureRunningAudioContext(): Promise<AudioContext | null> {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioContext) audioContext = new Ctx()
  if (audioContext.state === 'suspended') {
    try {
      await audioContext.resume()
    } catch {
      /* */
    }
  }
  return audioContext.state === 'running' ? audioContext : null
}

function prunePlayedOrderIds(now: number) {
  for (const [id, at] of playedOrderAt) {
    if (now - at > ORDER_ID_DEDUPE_MS * 3) playedOrderAt.delete(id)
  }
}

/**
 * Dispara alerta de novo pedido. Marca IDs só após o áudio enfileirar com sucesso.
 */
export async function requestNewOrderAlertSound(orderIds: string[], batchKey: string): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (!isSoundEnabled()) return false

  const ids = [...new Set(orderIds.map((id) => String(id || '').trim()).filter(Boolean))]
  if (ids.length === 0) return false

  const now = Date.now()
  prunePlayedOrderIds(now)

  const freshIds = ids.filter((id) => now - (playedOrderAt.get(id) ?? 0) >= ORDER_ID_DEDUPE_MS)
  if (freshIds.length === 0) return false

  if (batchKey && batchKey === lastBatchKey && now - lastBatchAt < BATCH_DEDUPE_MS) return false

  const ctx = await ensureRunningAudioContext()
  if (!ctx) return false

  try {
    await playNewOrderArrivalAlert(ctx, readVolumeBoost())
    const playedAt = Date.now()
    for (const id of freshIds) playedOrderAt.set(id, playedAt)
    if (batchKey) {
      lastBatchKey = batchKey
      lastBatchAt = playedAt
    }
    return true
  } catch (e) {
    console.warn('[order-alert-sound-engine] falha ao tocar alerta:', e)
    return false
  }
}

async function requestMesaAlertSound(dedupeKey: string): Promise<void> {
  if (!isSoundEnabled()) return
  const now = Date.now()
  if (dedupeKey && dedupeKey === lastMesaKey && now - lastMesaAt < MESA_DEDUPE_MS) return
  const ctx = await ensureRunningAudioContext()
  if (!ctx) return
  try {
    await playNewOrderArrivalAlert(ctx, readVolumeBoost())
    lastMesaKey = dedupeKey
    lastMesaAt = Date.now()
  } catch {
    /* */
  }
}

/** Registra listeners globais — chamar uma vez no layout do tenant. */
export function startOrderAlertSoundBridge(): void {
  if (typeof window === 'undefined' || bridgeStarted) return
  bridgeStarted = true

  window.addEventListener(NEW_ORDER_PLAY_SOUND_EVENT, (ev) => {
    const detail = (ev as CustomEvent<NewOrderPlaySoundEventDetail>).detail
    const orderIds = Array.isArray(detail?.orderIds) ? detail.orderIds : []
    const batchKey = String(detail?.batchKey || orderIds.join(','))
    void requestNewOrderAlertSound(orderIds, batchKey)
  })

  window.addEventListener(MESA_QR_PLAY_SOUND_EVENT, (ev) => {
    const key =
      (ev as CustomEvent<{ dedupeKey?: string }>).detail?.dedupeKey ?? `mesa-${Date.now()}`
    void requestMesaAlertSound(key)
  })
}

/** Prévia / desbloqueio de áudio (botão do painel). */
export async function previewOrderAlertSound(): Promise<boolean> {
  const ctx = await ensureRunningAudioContext()
  if (!ctx) return false
  try {
    const { playOrderAlertPreview } = await import('@/lib/tenant/order-alert-audio')
    await playOrderAlertPreview(ctx)
    return true
  } catch {
    return false
  }
}

export function isOrderAlertAudioContextBlocked(): boolean {
  return !!audioContext && audioContext.state === 'suspended'
}
