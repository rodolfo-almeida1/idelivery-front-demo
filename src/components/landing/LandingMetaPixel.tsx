'use client'

import { useEffect } from 'react'

type FbqFn = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue?: unknown[]
  loaded?: boolean
  version?: string
  push?: (...args: unknown[]) => void
}

declare global {
  interface Window {
    fbq?: FbqFn
    _fbq?: FbqFn
    __IDELIVERY_FB_PIXEL_INIT__?: boolean
  }
}

const META_PIXEL_ID = '1594779598278859'

export function LandingMetaPixel() {
  useEffect(() => {
    try {
      if (typeof window === 'undefined') return

      // Boot loader somente uma vez por página.
      if (!window.fbq) {
        const n: FbqFn = function (...args: unknown[]) {
          if (n.callMethod) {
            n.callMethod(...args)
            return
          }
          n.queue = n.queue || []
          n.queue.push(args)
        } as FbqFn

        if (!window._fbq) window._fbq = n
        n.push = (...args: unknown[]) => {
          n.queue = n.queue || []
          n.queue.push(args)
        }
        n.loaded = true
        n.version = '2.0'
        n.queue = []
        window.fbq = n

        const script = document.createElement('script')
        script.async = true
        script.src = 'https://connect.facebook.net/en_US/fbevents.js'
        document.head.appendChild(script)
      }

      if (!window.__IDELIVERY_FB_PIXEL_INIT__) {
        window.fbq?.('init', META_PIXEL_ID)
        window.__IDELIVERY_FB_PIXEL_INIT__ = true
      }

      // Evita duplicate PageView no mesmo path durante a sessão do navegador.
      const pathKey = `${window.location.pathname}${window.location.search}`
      const sessionKey = `idelivery_fb_pageview:${META_PIXEL_ID}:${pathKey}`
      if (!window.sessionStorage.getItem(sessionKey)) {
        window.fbq?.('track', 'PageView')
        window.sessionStorage.setItem(sessionKey, '1')
      }
    } catch {
      // Não interrompe render da landing se pixel falhar.
    }
  }, [])

  return (
    <noscript>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        height="1"
        width="1"
        style={{ display: 'none' }}
        src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
        alt=""
      />
    </noscript>
  )
}

