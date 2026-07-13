'use client'

import { useEffect } from 'react'
import { scrollToLandingSection } from '@/components/landing/landing-scroll'

export function LandingHashScroll() {
  useEffect(() => {
    const run = () => {
      const raw = window.location.hash?.replace(/^#/, '')?.trim()
      if (!raw) return
      scrollToLandingSection(raw, 'auto')
    }

    run()
    const t1 = window.setTimeout(run, 40)
    const t2 = window.setTimeout(run, 150)
    const t3 = window.setTimeout(run, 400)
    const onHash = () => run()
    window.addEventListener('hashchange', onHash)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])

  return null
}
