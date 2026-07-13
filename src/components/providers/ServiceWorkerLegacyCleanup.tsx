'use client'

import { useEffect } from 'react'

/** Incrementar quando for preciso forçar nova limpeza em browsers que já correram versões antigas. */
const CLEANUP_FLAG = 'idelivery_sw_legacy_cleanup_v5'

/**
 * Versões antigas do `public/sw.js` interceptavam todos os GET e cacheavam `/_next/*`,
 * o que podia servir HTML/CSS errados após deploy (layout “sem Tailwind”).
 * Corre uma vez por browser e remove SW + caches legados.
 */
export function ServiceWorkerLegacyCleanup() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      if (localStorage.getItem(CLEANUP_FLAG)) return
      localStorage.setItem(CLEANUP_FLAG, '1')

      if ('caches' in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            if (key.toLowerCase().includes('idelivery')) {
              caches.delete(key)
            }
          })
        })
      }

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((reg) => reg.unregister())
        })
      }
    } catch {
      /* ignore */
    }
  }, [])

  return null
}
