/** Sufixo do id no menu (desktop vs mobile) — evita ids duplicados no DOM. */
export type PanelTourNavSuffix = '-desktop' | '-mobile'

export function panelTourElementId(anchor: string, suffix: PanelTourNavSuffix): string {
  return `panel-tour-${anchor}${suffix}`
}

/** Resolve o elemento visível do menu (sidebar desktop ou drawer mobile). */
export function resolvePanelTourNavElement(anchor: string): HTMLElement | undefined {
  const desktop = document.getElementById(panelTourElementId(anchor, '-desktop'))
  const mobile = document.getElementById(panelTourElementId(anchor, '-mobile'))
  const pick = (el: HTMLElement | null) => {
    if (!el) return undefined
    if (el.offsetParent !== null) return el
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
    return undefined
  }
  return pick(desktop) ?? pick(mobile) ?? desktop ?? mobile ?? undefined
}

export const PANEL_TOUR_OPEN_SECTION = 'idelivery-panel-tour-open-section' as const
