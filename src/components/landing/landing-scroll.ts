/** Offset abaixo do header fixo (~h-16 + folga). Alinhe com `scroll-mt-*` das seções. */
export const LANDING_HEADER_OFFSET_PX = 96

function getSectionEl(id: string): HTMLElement | null {
  const el = document.getElementById(id)
  return el instanceof HTMLElement ? el : null
}

function scrollWindowToY(top: number, behavior: ScrollBehavior) {
  const y = Math.max(0, Math.round(top))
  const se = document.scrollingElement ?? document.documentElement
  try {
    se.scrollTo({ top: y, left: 0, behavior })
  } catch {
    se.scrollTop = y
  }
  window.scrollTo({ top: y, left: 0, behavior })
}

/**
 * Rola até a secção. Usa `scrollIntoView` + `scroll-margin-top` nas seções; fallback com offset.
 */
export function scrollToLandingSection(id: string, behavior: ScrollBehavior = 'auto') {
  if (typeof document === 'undefined') return

  const run = (attempt: number) => {
    if (id === 'inicio') {
      scrollWindowToY(0, behavior)
      return
    }

    const el = getSectionEl(id)
    if (!el) {
      if (attempt < 50) window.setTimeout(() => run(attempt + 1), 40)
      return
    }

    try {
      el.scrollIntoView({ behavior, block: 'start', inline: 'nearest' })
    } catch {
      const rect = el.getBoundingClientRect()
      const top = rect.top + window.scrollY - LANDING_HEADER_OFFSET_PX
      scrollWindowToY(top, behavior)
    }
  }

  run(0)
}

let scrollRestorationPatched = false

function ensureManualScrollRestoration() {
  if (scrollRestorationPatched || typeof history === 'undefined') return
  try {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    scrollRestorationPatched = true
  } catch {
    /* ignore */
  }
}

export function goToLandingSection(id: string) {
  ensureManualScrollRestoration()

  if (id === 'inicio') {
    scrollWindowToY(0, 'smooth')
    window.requestAnimationFrame(() => setLandingHash('inicio'))
    return
  }

  // Só `smooth` — antes havia `scrollIntoView(..., 'auto')` no rAF e timeouts que
  // interrompiam a animação nativa e a página “saltava” para o destino.
  scrollToLandingSection(id, 'smooth')
  window.requestAnimationFrame(() => setLandingHash(id))
}

export function setLandingHash(id: string) {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') return
  const path = window.location.pathname || '/'
  const qs = window.location.search || ''
  const next = id === 'inicio' ? `${path}${qs}` : `${path}${qs}#${id}`
  window.history.replaceState(null, '', next)
}
