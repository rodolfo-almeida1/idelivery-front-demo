'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SalaoSnapshot } from '@/lib/presencial/types'
import { useSalaoRealtime } from '@/hooks/useSalaoRealtime'

export function useSalaoMesas(options?: {
  pollMs?: number
  enabled?: boolean
  initial?: SalaoSnapshot | null
  realtime?: boolean
}) {
  const enabled = options?.enabled !== false
  /** 0 = só SSE + fallback lento; >0 = polling adicional. */
  const pollMs = options?.pollMs ?? 0
  const useRealtime = options?.realtime !== false

  const [snapshot, setSnapshot] = useState<SalaoSnapshot | null>(options?.initial ?? null)
  const [loading, setLoading] = useState(!options?.initial)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!enabled) return
    try {
      const res = await fetch('/api/presencial/salao/snapshot', { cache: 'no-store' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Erro ao carregar mesas')
      }
      const data = (await res.json()) as SalaoSnapshot
      setSnapshot(data)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar mesas')
    } finally {
      setLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    void reload()
  }, [enabled, reload])

  useSalaoRealtime(reload, enabled && useRealtime)

  useEffect(() => {
    if (!enabled) return
    const fallbackMs = pollMs && pollMs >= 1000 ? pollMs : useRealtime ? 45_000 : 0
    if (!fallbackMs) return
    const id = setInterval(() => void reload(), fallbackMs)
    return () => clearInterval(id)
  }, [enabled, pollMs, reload, useRealtime])

  return { snapshot, loading, error, reload, setSnapshot }
}
