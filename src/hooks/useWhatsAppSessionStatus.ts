'use client'

import { useCallback, useEffect, useState } from 'react'

export type WhatsAppSessionStatus = 'idle' | 'checking' | 'ready' | 'disconnected'

export function useWhatsAppSessionStatus(enabled: boolean) {
  const [status, setStatus] = useState<WhatsAppSessionStatus>('idle')

  const refresh = useCallback(async () => {
    if (!enabled) {
      setStatus('idle')
      return
    }
    setStatus('checking')
    try {
      const res = await fetch(`/api/whatsapp/session?checkStatus=true&fresh=1&_=${Date.now()}`, {
        cache: 'no-store',
      })
      const data = await res.json().catch(() => ({}))
      const sessionStatus = data?.data?.status
      if (data?.success && (sessionStatus === 'READY' || sessionStatus === 'AUTHENTICATED')) {
        setStatus('ready')
      } else {
        setStatus('disconnected')
      }
    } catch {
      setStatus('disconnected')
    }
  }, [enabled])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onLinked = () => setStatus('ready')
    const onUnlinked = () => setStatus('disconnected')
    window.addEventListener('idelivery:whatsapp-session-linked', onLinked)
    window.addEventListener('idelivery:whatsapp-session-unlinked', onUnlinked)
    return () => {
      window.removeEventListener('idelivery:whatsapp-session-linked', onLinked)
      window.removeEventListener('idelivery:whatsapp-session-unlinked', onUnlinked)
    }
  }, [])

  return { status, refresh, isConnected: status === 'ready' }
}
