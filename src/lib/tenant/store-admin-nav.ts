export type StoreAdminNavItem = {
  label: string
  href: string
  /** Corresponde ao início do pathname (ex.: /delivery-drivers inclui /history) */
  matchPrefix?: boolean
}

/** Abas horizontais e submenus da sidebar — Administrar loja (estilo Brendi). */
export const STORE_ADMIN_NAV: StoreAdminNavItem[] = [
  { label: 'Dados da loja', href: '/perfil' },
  { label: 'Horários', href: '/operating-hours' },
  { label: 'Entrega', href: '/settings/entrega' },
  { label: 'Pagamento', href: '/settings/pagamento' },
  { label: 'Motoboys', href: '/delivery-drivers', matchPrefix: true },
  { label: 'Impressão', href: '/settings/impressao' },
  { label: 'Config. do salão', href: '/settings/salao' },
  { label: 'Usuários', href: '/settings/usuarios' },
]

export function isStoreAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return STORE_ADMIN_NAV.some((item) => isStoreAdminNavItemActive(pathname, item))
}

export function isStoreAdminNavItemActive(pathname: string, item: StoreAdminNavItem): boolean {
  if (item.matchPrefix) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`)
  }
  return pathname === item.href
}

export function getActiveStoreAdminNavItem(pathname: string): StoreAdminNavItem | undefined {
  return STORE_ADMIN_NAV.find((item) => isStoreAdminNavItemActive(pathname, item))
}
