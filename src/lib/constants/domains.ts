/** Sempre retorna domínio do menu em ASCII (menu.idelivery.app) para evitar punycode (xn--menu-z76a) no link. */
function normalizeMenuDomain(): string {
  const raw = (process.env.NEXT_PUBLIC_MENU_DOMAIN || 'menu.idelivery.app').trim()
  if (raw.endsWith('.idelivery.app') && (raw.startsWith('menu.') || raw.startsWith('menú.') || /^xn--/.test(raw))) {
    return 'menu.idelivery.app'
  }
  return raw
}

/** Retorna true se o host é o domínio do cardápio (aceita menu.idelivery.app, menú ou punycode). */
export function isMenuHost(host: string): boolean {
  const h = host.toLowerCase().trim()
  const menu = normalizeMenuDomain()
  if (h === menu) return true
  if (h.endsWith('.idelivery.app') && (h.startsWith('xn--') || h.startsWith('menú.'))) return true
  return false
}

/**
 * Constantes de domínios da plataforma iDelivery
 * 
 * Estrutura:
 * - BASE: Landing page (idelivery.app)
 * - APP: Dashboard/Painel (painel.idelivery.app)
 * - MENU: Cardápios públicos (menu.idelivery.app/{slug})
 * - BOT: Bot WhatsApp (bot.idelivery.app)
 */
export const DOMAINS = {
  // Domínio principal da aplicação administrativa (Dashboard/Painel)
  APP: process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app',
  
  // Domínio para cardápios públicos (normalizado para ASCII)
  MENU: normalizeMenuDomain(),
  
  // Domínio base (Landing page)
  BASE: process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app',
  
  // Domínio do bot WhatsApp (se aplicável)
  BOT: process.env.NEXT_PUBLIC_BOT_DOMAIN || 'bot.idelivery.app',

  /** Painel da plataforma de entregadores (rede multi-loja) */
  ENTREGAS: process.env.NEXT_PUBLIC_ENTREGAS_DOMAIN || 'entregas.idelivery.app',
} as const

/**
 * URLs completas
 */
export const URLS = {
  APP: `https://${DOMAINS.APP}`,
  MENU: `https://${DOMAINS.MENU}`,
  BASE: `https://${DOMAINS.BASE}`,
  BOT: `https://${DOMAINS.BOT}`,
  ENTREGAS: `https://${DOMAINS.ENTREGAS}`,
} as const

export function isEntregasHost(host: string): boolean {
  const h = host.toLowerCase().replace(/:\d+$/, '')
  const entregas = DOMAINS.ENTREGAS.toLowerCase()
  return h === entregas || h === 'entregas.vixeentrega.com'
}

