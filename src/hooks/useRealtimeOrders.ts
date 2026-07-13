import { useEffect, useRef } from 'react'
import {
  MESA_QR_PLAY_SOUND_EVENT,
  NEW_ORDER_PLAY_SOUND_EVENT,
  PANEL_ATTENTION_MESA_EVENT,
  PANEL_ATTENTION_ORDERS_EVENT,
  PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT,
  SALAO_CHANGED_EVENT,
  type PanelAttentionMesaEventDetail,
} from '@/lib/tenant/panel-attention-events'
import { parseMesaQrAttentionSummary } from '@/lib/presencial/mesa-qr-attention'

interface Order {
  id: string
  status: string
  [key: string]: any
}

export type PanelAttentionSignalLite = {
  id?: string
  kind?: string | null
  orderId?: string | null
  summary?: string | null
}

export type PanelAttentionPayload = { orderIds: string[]; signals?: PanelAttentionSignalLite[] }

type RealtimeListener = {
  onNewOrder?: (order: Order) => void
  onOrderChanged?: (orders: Order[]) => void
  onPanelAttention?: (payload: PanelAttentionPayload) => void
}

/** Evita evento duplicado quando várias abas instanciam o mesmo SSE. */
let lastPanelAttentionSigKey = ''
let lastPanelAttentionSigAt = 0
let lastWaHandoffSigKey = ''
let lastWaHandoffSigAt = 0

const listeners = new Set<RealtimeListener>()
let sharedEventSource: EventSource | null = null
let sharedReconnectTimer: ReturnType<typeof setTimeout> | null = null

function notifyAllListeners(fn: (listener: RealtimeListener) => void) {
  for (const listener of listeners) {
    fn(listener)
  }
}

function dispatchNewOrderPlaySound(orderIds: string[], batchKey: string) {
  if (typeof window === 'undefined') return
  const ids = [...new Set(orderIds.filter((id) => typeof id === 'string' && id.length > 0))]
  if (ids.length === 0) return
  window.dispatchEvent(
    new CustomEvent(NEW_ORDER_PLAY_SOUND_EVENT, {
      detail: { orderIds: ids, batchKey },
    })
  )
}

function handleStreamMessage(event: MessageEvent) {
  try {
    const data = JSON.parse(event.data)

    if (data.type === 'new_order') {
      const orders = Array.isArray(data.orders) ? data.orders : data.order ? [data.order] : []
      if (orders.length > 0) {
        const orderIds = orders.map((o: Order) => String(o?.id || '')).filter(Boolean)
        const batchKey = `sse-new:${orderIds.slice().sort().join(',')}`
        dispatchNewOrderPlaySound(orderIds, batchKey)
        for (const order of orders) {
          notifyAllListeners((l) => l.onNewOrder?.(order))
        }
      }
    } else if (data.type === 'order_changed') {
      const orders = data.orders || []
      notifyAllListeners((l) => l.onOrderChanged?.(orders))
    } else if (data.type === 'panel_attention') {
      const signals = Array.isArray(data.signals) ? data.signals : []
      const sigKey = signals.map((s: { id: string }) => s.id).join('|')
      const now = Date.now()

      const rawOrderIds: string[] = []
      for (const s of signals as Array<{ orderId?: string | null }>) {
        const id = s.orderId
        if (typeof id === 'string' && id.length > 0) rawOrderIds.push(id)
      }
      const orderIds = [...new Set(rawOrderIds)]

      const newOrderIds = [
        ...new Set(
          (signals as Array<{ kind?: string; orderId?: string | null }>)
            .filter((s) => s.kind === 'new_order')
            .map((s) => s.orderId)
            .filter((oid): oid is string => typeof oid === 'string' && oid.length > 0)
        ),
      ]
      if (newOrderIds.length > 0) {
        dispatchNewOrderPlaySound(newOrderIds, `panel-attn:${sigKey || newOrderIds.join(',')}`)
      }

      if (
        sigKey &&
        (sigKey !== lastPanelAttentionSigKey || now - lastPanelAttentionSigAt > 2000)
      ) {
        lastPanelAttentionSigKey = sigKey
        lastPanelAttentionSigAt = now

        const waSignals = (signals as Array<{ id: string; kind?: string }>).filter(
          (s) =>
            s.kind === 'whatsapp_human_handoff' ||
            s.kind === 'whatsapp_extra_request' ||
            s.kind === 'whatsapp_cancel_request'
        )
        if (typeof window !== 'undefined' && waSignals.length > 0) {
          const waKey = waSignals.map((s) => s.id).join('|')
          if (waKey && (waKey !== lastWaHandoffSigKey || now - lastWaHandoffSigAt > 1500)) {
            lastWaHandoffSigKey = waKey
            lastWaHandoffSigAt = now
            window.dispatchEvent(
              new CustomEvent(PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT, { detail: { signals: waSignals } })
            )
          }
        }

        if (typeof window !== 'undefined' && orderIds.length > 0) {
          window.dispatchEvent(
            new CustomEvent(PANEL_ATTENTION_ORDERS_EVENT, { detail: { orderIds } })
          )
        }

        const salaoSignals = (
          signals as Array<{ id: string; kind?: string; summary?: string | null }>
        ).filter(
          (s) =>
            s.kind === 'mesa_self_order' ||
            s.kind === 'salao_staff_order' ||
            s.kind === 'salao_kitchen_ready'
        )
        if (typeof window !== 'undefined' && salaoSignals.length > 0) {
          const mesaQrSignal = salaoSignals.find((s) => s.kind === 'mesa_self_order')
          const staffSignal = salaoSignals.find(
            (s) => s.kind === 'salao_staff_order'
          ) as { id?: string; orderId?: string | null } | undefined
          const mesaQr = parseMesaQrAttentionSummary(mesaQrSignal?.summary ?? null)
          const detail: PanelAttentionMesaEventDetail = {
            signals: salaoSignals,
            mesaQr,
          }
          window.dispatchEvent(new CustomEvent(PANEL_ATTENTION_MESA_EVENT, { detail }))
          window.dispatchEvent(new CustomEvent(SALAO_CHANGED_EVENT, { detail }))
          const soundSignal = mesaQrSignal ?? staffSignal
          if (soundSignal) {
            window.dispatchEvent(
              new CustomEvent(MESA_QR_PLAY_SOUND_EVENT, {
                detail: {
                  dedupeKey:
                    soundSignal.id ??
                    `salao-${mesaQr?.mesaId ?? (soundSignal as { orderId?: string }).orderId ?? 'x'}`,
                },
              })
            )
          }
        }
      }

      notifyAllListeners((l) =>
        l.onPanelAttention?.({ orderIds, signals: signals as PanelAttentionSignalLite[] })
      )
    }
  } catch (error) {
    console.error('Erro ao processar evento SSE:', error)
  }
}

function connectSharedStream() {
  if (typeof window === 'undefined') return
  if (sharedEventSource) return

  sharedEventSource = new EventSource('/api/orders/stream')

  sharedEventSource.onmessage = handleStreamMessage

  sharedEventSource.onerror = () => {
    if (sharedEventSource) {
      sharedEventSource.close()
      sharedEventSource = null
    }
    if (sharedReconnectTimer) clearTimeout(sharedReconnectTimer)
    sharedReconnectTimer = setTimeout(connectSharedStream, 2500)
  }
}

function disconnectSharedStreamIfIdle() {
  if (listeners.size > 0) return
  if (sharedReconnectTimer) {
    clearTimeout(sharedReconnectTimer)
    sharedReconnectTimer = null
  }
  sharedEventSource?.close()
  sharedEventSource = null
}

export function useRealtimeOrders(
  onNewOrder?: (order: Order) => void,
  onOrderChanged?: (orders: Order[]) => void,
  onPanelAttention?: (payload: PanelAttentionPayload) => void
) {
  const onNewRef = useRef(onNewOrder)
  const onChangedRef = useRef(onOrderChanged)
  const onPanelAttentionRef = useRef(onPanelAttention)
  onNewRef.current = onNewOrder
  onChangedRef.current = onOrderChanged
  onPanelAttentionRef.current = onPanelAttention

  useEffect(() => {
    const listener: RealtimeListener = {
      onNewOrder: (order) => onNewRef.current?.(order),
      onOrderChanged: (orders) => onChangedRef.current?.(orders),
      onPanelAttention: (payload) => onPanelAttentionRef.current?.(payload),
    }

    listeners.add(listener)
    connectSharedStream()

    return () => {
      listeners.delete(listener)
      disconnectSharedStreamIfIdle()
    }
  }, [])
}
