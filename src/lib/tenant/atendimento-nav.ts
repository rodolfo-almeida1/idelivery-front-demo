export type AtendimentoNavItem = {
  label: string
  href: string
  matchPrefix?: boolean
}

/** Abas e submenu Atendimento (WhatsApp / agente) — estilo Brendi. */
export const ATENDIMENTO_NAV: AtendimentoNavItem[] = [
  { label: 'Configurações', href: '/atendimento/configuracoes' },
  { label: 'Informações', href: '/atendimento/informacoes' },
  { label: 'Recuperador de vendas', href: '/atendimento/recuperador' },
  { label: 'Lista de bloqueio', href: '/atendimento/bloqueio' },
  { label: 'Notificações', href: '/atendimento/notificacoes' },
]

export function isAtendimentoPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return (
    ATENDIMENTO_NAV.some((item) => isAtendimentoNavItemActive(pathname, item)) ||
    pathname.startsWith('/settings/whatsapp')
  )
}

export function isAtendimentoNavItemActive(pathname: string, item: AtendimentoNavItem): boolean {
  if (item.matchPrefix) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`)
  }
  return pathname === item.href
}

export function getActiveAtendimentoNavItem(pathname: string): AtendimentoNavItem | undefined {
  return ATENDIMENTO_NAV.find((item) => isAtendimentoNavItemActive(pathname, item))
}
