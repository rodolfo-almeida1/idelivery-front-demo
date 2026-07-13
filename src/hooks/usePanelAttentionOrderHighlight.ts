'use client'

import { useCallback, useEffect, useState } from 'react'
import { PANEL_ATTENTION_ORDERS_EVENT } from '@/lib/tenant/panel-attention-events'

const RING =
  'ring-4 ring-amber-500 ring-offset-2 dark:ring-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.45)] z-[5]'

/**
 * Destaque temporário no card/linha do pedido quando o cliente pede extra pelo WhatsApp.
 */
export function usePanelAttentionOrderHighlight(durationMs = 32000) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set())

  useEffect(() => {
    let clearTimer: ReturnType<typeof setTimeout> | null = null
    const onEvt = (e: Event) => {
      const ce = e as CustomEvent<{ orderIds: string[] }>
      const orderIds = ce.detail?.orderIds?.filter(Boolean) ?? []
      if (!orderIds.length) return
      if (clearTimer) clearTimeout(clearTimer)
      setIds(new Set(orderIds))
      clearTimer = setTimeout(() => {
        setIds(new Set())
        clearTimer = null
      }, durationMs)
    }
    window.addEventListener(PANEL_ATTENTION_ORDERS_EVENT, onEvt as EventListener)
    return () => {
      if (clearTimer) clearTimeout(clearTimer)
      window.removeEventListener(PANEL_ATTENTION_ORDERS_EVENT, onEvt as EventListener)
    }
  }, [durationMs])

  const highlightClass = useCallback((orderId: string) => (ids.has(orderId) ? `${RING} animate-pulse` : ''), [ids])

  const isHighlighted = useCallback((orderId: string) => ids.has(orderId), [ids])

  return { highlightClass, isHighlighted }
}
