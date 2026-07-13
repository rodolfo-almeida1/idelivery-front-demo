import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  Brain,
  CalendarClock,
  Facebook,
  Stamp,
} from 'lucide-react'

export const MARKETING_DISPAROS_TABS = [
  { id: 'estatisticas', label: 'Estatísticas', href: '/marketing/estatisticas', icon: BarChart3 },
  {
    id: 'disparos-inteligentes',
    label: 'Disparos Inteligentes',
    href: '/marketing/disparos-inteligentes',
    icon: Brain,
  },
  {
    id: 'disparos-programados',
    label: 'Disparos programados',
    href: '/marketing/disparos-programados',
    icon: CalendarClock,
  },
  {
    id: 'fidelidade',
    label: 'Programas de Fidelidade',
    href: '/marketing/fidelidade',
    icon: Stamp,
  },
] as const

export type MarketingDisparosTabId = (typeof MARKETING_DISPAROS_TABS)[number]['id']

export const MARKETING_SIDEBAR_CHILDREN: {
  label: string
  href?: string
  icon: LucideIcon
  comingSoon?: boolean
}[] = [
  { label: 'Tráfego Pago', href: '/marketing/trafego-pago', icon: Facebook, comingSoon: true },
  { label: 'Estatísticas', href: '/marketing/estatisticas', icon: BarChart3 },
  { label: 'Disparos Inteligentes', href: '/marketing/disparos-inteligentes', icon: Brain },
  { label: 'Disparos programados', href: '/marketing/disparos-programados', icon: CalendarClock },
  { label: 'Programas de fidelidade', href: '/marketing/fidelidade', icon: Stamp },
]

export function isMarketingDisparosPath(pathname: string | null): boolean {
  if (!pathname) return false
  return (
    pathname.startsWith('/marketing') &&
    !pathname.startsWith('/marketing/trafego-pago')
  )
}

export function marketingTabFromPath(pathname: string | null): MarketingDisparosTabId {
  const tab = MARKETING_DISPAROS_TABS.find((t) => pathname?.startsWith(t.href))
  return tab?.id ?? 'estatisticas'
}
