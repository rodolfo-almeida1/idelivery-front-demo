export type MenuWelcomePopupSettings = {
  enabled: boolean
  title: string
  subtitle: string
  productIds: string[]
}

export const DEFAULT_MENU_WELCOME_POPUP: MenuWelcomePopupSettings = {
  enabled: false,
  title: 'Ofertas Imperdíveis',
  subtitle: 'Confira o que separamos para você!',
  productIds: [],
}

export function parseMenuWelcomePopupSettings(raw: unknown): MenuWelcomePopupSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MENU_WELCOME_POPUP }
  const o = raw as Record<string, unknown>
  const productIds = Array.isArray(o.productIds)
    ? o.productIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : []
  return {
    enabled: Boolean(o.enabled),
    title:
      typeof o.title === 'string' && o.title.trim()
        ? o.title.trim().slice(0, 80)
        : DEFAULT_MENU_WELCOME_POPUP.title,
    subtitle:
      typeof o.subtitle === 'string' && o.subtitle.trim()
        ? o.subtitle.trim().slice(0, 160)
        : DEFAULT_MENU_WELCOME_POPUP.subtitle,
    productIds,
  }
}

export function menuWelcomePopupSessionKey(tenantSlug: string): string {
  return `idelivery-welcome-popup:${tenantSlug}`
}
