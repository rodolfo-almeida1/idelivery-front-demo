'use client'

import { useEffect, useRef } from 'react'
import { SALAO_CHANGED_EVENT } from '@/lib/tenant/panel-attention-events'

/** SSE do salão — atualiza snapshot sem polling agressivo. */
export function useSalaoRealtime(onChanged?: () => void, enabled = true) {
  const onChangedRef = useRef(onChanged)
  onChangedRef.current = onChanged

  useEffect(() => {
    if (!enabled) return

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let eventSource: EventSource | null = null

    const connect = () => {
      eventSource = new EventSource('/api/presencial/salao/stream')

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as { type?: string }
          if (data.type === 'salao_changed') {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent(SALAO_CHANGED_EVENT, { detail: data }))
            }
            onChangedRef.current?.()
          }
        } catch (error) {
          console.error('[useSalaoRealtime]', error)
        }
      }

      eventSource.onerror = () => {
        eventSource?.close()
        eventSource = null
        if (reconnectTimer) clearTimeout(reconnectTimer)
        reconnectTimer = setTimeout(connect, 3000)
      }
    }

    connect()

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer)
      eventSource?.close()
    }
  }, [enabled])
}
