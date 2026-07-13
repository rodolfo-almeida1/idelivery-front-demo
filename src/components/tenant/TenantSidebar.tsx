'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Package,
  Ticket,
  FileText,
  Star,
  Sparkles,
  Tag,
  CreditCard,
  Wallet,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Link2,
  User,
  MessageCircle,
  Palette,
  SquareStack,
  Receipt,
  LifeBuoy,
  ConciergeBell,
  Gift,
  ChefHat,
  Banknote,
  UtensilsCrossed,
  ListOrdered,
  ShoppingBag,
  Store,
  BarChart3,
  Target,
  Lock,
} from 'lucide-react'
import { MARKETING_SIDEBAR_CHILDREN } from '@/lib/marketing/disparos-nav'
import {
  STORE_ADMIN_NAV,
  isStoreAdminPath,
  isStoreAdminNavItemActive,
} from '@/lib/tenant/store-admin-nav'
import {
  ATENDIMENTO_NAV,
  isAtendimentoPath,
  isAtendimentoNavItemActive,
} from '@/lib/tenant/atendimento-nav'
import { cn } from '@/lib/utils'
import {
  tenantPanelAccent,
  tenantSidebarSubmenuLinkClass,
} from '@/lib/tenant/tenant-panel-styles'
import { DarkModeToggle } from '@/components/shared/DarkModeToggle'
import { TenantSidebarMenuActions } from '@/components/tenant/TenantSidebarMenuActions'
import { useState } from 'react'
import { useTenantPlanCapabilities } from '@/contexts/TenantPlanCapabilitiesContext'

const TRIAL_BANNER_DISMISS_PREFIX = 'tenant-trial-banner-dismissed:'

import { PANEL_TOUR_OPEN_SECTION, panelTourElementId, type PanelTourNavSuffix } from '@/lib/tenant/panel-tour'
import { filterMenuByScopes } from '@/lib/auth/filter-tenant-menu'
import type { TenantScope } from '@/lib/auth/tenant-permissions'

interface MenuItem {
  label: string
  href?: string
  icon: React.ComponentType<{ className?: string }>
  children?: MenuItem[]
  /** Subitens só com texto (estilo Brendi — ex.: Administrar loja) */
  plainSubmenu?: boolean
  /** Ancora do tour guiado (id: panel-tour-{id}{navSuffix}) */
  tourAnchorId?: string
  /** Item visível mas sem navegação (ex.: Tráfego Pago em breve) */
  comingSoon?: boolean
  /** Recurso bloqueado pelo plano — exibe cadeado e ainda permite abrir a tela de upgrade */
  locked?: boolean
  lockedPlanLabel?: string
}

type PlanMenuCaps = {
  marketing: boolean
  integrationsMarketplace: boolean
  studioAi: boolean
  presencial: boolean
  garcomApp: boolean
  isLegacyUnrestricted: boolean
}

function LockedPlanBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
      <Lock className="h-2.5 w-2.5" aria-hidden />
      {label}
    </span>
  )
}

function getMenuItems(
  presencialEnabled: boolean,
  presencialGarcomEnabled: boolean,
  tenantSlug?: string | null,
  kitchenEnabled = false,
  plan?: PlanMenuCaps
): MenuItem[] {
  const caps = plan ?? {
    marketing: false,
    integrationsMarketplace: false,
    studioAi: false,
    presencial: false,
    garcomApp: false,
    isLegacyUnrestricted: false,
  }
  const canUsePresencial = caps.isLegacyUnrestricted || caps.presencial
  const canUseGarcom = caps.isLegacyUnrestricted || caps.garcomApp
  const showPresencial = presencialEnabled && canUsePresencial
  const showGarcom = presencialGarcomEnabled && canUseGarcom
  const operacaoChildren: MenuItem[] = [
    {
      label: 'Visão geral',
      href: '/tenant-dashboard',
      icon: LayoutDashboard,
      tourAnchorId: 'dashboard',
    },
    {
      label: 'Gestor de pedidos',
      href: '/pdv',
      icon: ListOrdered,
      tourAnchorId: 'pdv',
    },
  ]
  operacaoChildren.push({
    label: 'Caixa',
    href: '/caixa',
    icon: Banknote,
    tourAnchorId: 'caixa',
    locked: !showPresencial,
    lockedPlanLabel: !canUsePresencial ? 'Master' : undefined,
  })

  const administrarLojaChildren: MenuItem[] = STORE_ADMIN_NAV.map((item) => ({
    label: item.label,
    href: item.href,
    icon: Store,
    locked: item.href === '/settings/salao' && !canUsePresencial,
    lockedPlanLabel: item.href === '/settings/salao' && !canUsePresencial ? 'Master' : undefined,
  }))

  const atendimentoChildren: MenuItem[] = ATENDIMENTO_NAV.map((item) => ({
    label: item.label,
    href: item.href,
    icon: MessageCircle,
  }))

  const items: MenuItem[] = [
    {
      label: 'Relatórios',
      icon: BarChart3,
      children: [
        { label: 'Relatórios de vendas', href: '/reports', icon: BarChart3 },
        {
          label: 'Histórico de pedidos',
          href: '/orders',
          icon: FileText,
          tourAnchorId: 'orders',
        },
      ],
    },
    {
      label: 'Operação',
      icon: LayoutDashboard,
      tourAnchorId: 'operacao-section',
      children: operacaoChildren,
    },
    ...(kitchenEnabled
      ? [
          {
            label: 'Cozinha',
            href: '/kitchen',
            icon: ChefHat,
            tourAnchorId: 'cozinha',
          } satisfies MenuItem,
        ]
      : []),
    {
      label: 'Atendimento',
      icon: MessageCircle,
      plainSubmenu: true,
      children: atendimentoChildren,
    },
    {
      label: 'Editor de cardápio',
      href: '/menu/editor',
      icon: Package,
      tourAnchorId: 'products',
    },
    {
      label: 'Cardápio',
      icon: Package,
      tourAnchorId: 'cardapio-section',
      children: [
        { label: 'Migrar cardápio', href: '/menu/migrar-cardapio', icon: FileText },
        { label: 'Promoções', href: '/promotions', icon: Tag },
        { label: 'Personalizar', href: '/menu/personalizar', icon: Palette },
      ],
    },
    {
      label: 'Cupons',
      href: '/coupons',
      icon: Ticket,
    },
    {
      label: 'Disparos e Fidelização',
      icon: Target,
      locked: !caps.isLegacyUnrestricted && !caps.marketing,
      lockedPlanLabel: !caps.isLegacyUnrestricted && !caps.marketing ? 'Crescimento' : undefined,
      children: [
        ...MARKETING_SIDEBAR_CHILDREN.map((item) => ({
          label: item.label,
          href: item.href,
          icon: item.icon,
          comingSoon: item.comingSoon,
          locked: !caps.isLegacyUnrestricted && !caps.marketing,
          lockedPlanLabel: !caps.isLegacyUnrestricted && !caps.marketing ? 'Crescimento' : undefined,
        })),
        {
          label: 'Avaliações',
          href: '/reviews',
          icon: Star,
          locked: !caps.isLegacyUnrestricted && !caps.marketing,
          lockedPlanLabel: !caps.isLegacyUnrestricted && !caps.marketing ? 'Crescimento' : undefined,
        },
        {
          label: 'Indique e Ganhe',
          href: '/indique',
          icon: Gift,
          locked: !caps.isLegacyUnrestricted && !caps.marketing,
          lockedPlanLabel: !caps.isLegacyUnrestricted && !caps.marketing ? 'Crescimento' : undefined,
        },
      ],
    },
    {
      label: 'Administrar loja',
      icon: Store,
      plainSubmenu: true,
      tourAnchorId: 'administrar-loja-section',
      children: administrarLojaChildren,
    },
    {
      label: 'Financeiro',
      icon: CreditCard,
      tourAnchorId: 'financeiro-section',
      children: [
        { label: 'Pagamentos', href: '/payments', icon: CreditCard, tourAnchorId: 'payments' },
        { label: 'Central Fiscal', href: '/fiscal', icon: Receipt },
        { label: 'Saques', href: '/withdrawals', icon: Wallet },
      ],
    },
    {
      label: 'Integrações',
      href: '/settings/integracoes',
      icon: Link2,
      locked: !caps.isLegacyUnrestricted && !caps.integrationsMarketplace,
      lockedPlanLabel:
        !caps.isLegacyUnrestricted && !caps.integrationsMarketplace ? 'Crescimento' : undefined,
    },
    {
      label: 'Studio AI',
      href: '/studio',
      icon: Sparkles,
      locked: !caps.isLegacyUnrestricted && !caps.studioAi,
      lockedPlanLabel: !caps.isLegacyUnrestricted && !caps.studioAi ? 'Master' : undefined,
    },
    {
      label: 'Clientes',
      href: '/clients',
      icon: User,
    },
  ]

  const salaoPlanLocked = !canUsePresencial
  const salaoModuleLocked = canUsePresencial && !presencialEnabled
  const salaoLocked = salaoPlanLocked || salaoModuleLocked
  const salaoChildren: MenuItem[] = [
    {
      label: 'Mesas',
      href: '/presencial/mesas',
      icon: SquareStack,
      locked: salaoLocked,
      lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
    },
    {
      label: 'Comandas',
      href: '/presencial/comandas',
      icon: Receipt,
      locked: salaoLocked,
      lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
    },
    {
      label: 'Vender no balcão',
      href: '/pdv?tab=mesas&balcao=nova',
      icon: ShoppingBag,
      locked: salaoLocked,
      lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
    },
  ]
  if (canUseGarcom) {
    if (tenantSlug) {
      salaoChildren.push({
        label: 'App garçom (cadastro)',
        href: '/presencial/garcom',
        icon: ConciergeBell,
        locked: salaoLocked || !showGarcom,
        lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
      })
    }
    salaoChildren.push({
      label: 'Garçons (cadastro)',
      href: '/presencial/garcom',
      icon: ConciergeBell,
      locked: salaoLocked || !showGarcom,
      lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
    })
  } else if (!caps.isLegacyUnrestricted) {
    salaoChildren.push({
      label: 'App garçom',
      href: '/presencial/garcom',
      icon: ConciergeBell,
      locked: true,
      lockedPlanLabel: 'Master',
    })
  }
  const insertAt = kitchenEnabled ? 2 : 1
  items.splice(insertAt, 0, {
    label: 'Salão',
    icon: UtensilsCrossed,
    tourAnchorId: 'salao-section',
    locked: salaoLocked,
    lockedPlanLabel: salaoPlanLocked ? 'Master' : undefined,
    children: salaoChildren,
  })

  items.push({
    label: 'Ajuda',
    icon: LifeBuoy,
    children: [{ label: 'Bugs e sugestões', href: '/feedback', icon: MessageCircle }],
  })

  return items
}

interface MenuSectionProps {
  item: MenuItem
  pathname: string
  isOpen: boolean
  onToggle: () => void
  onLinkClick?: () => void
  navSuffix: PanelTourNavSuffix
}

function childPathActive(pathname: string, href: string | undefined): boolean {
  if (!href) return false
  const adminItem = STORE_ADMIN_NAV.find((n) => n.href === href)
  if (adminItem) return isStoreAdminNavItemActive(pathname, adminItem)
  const atendimentoItem = ATENDIMENTO_NAV.find((n) => n.href === href)
  if (atendimentoItem) return isAtendimentoNavItemActive(pathname, atendimentoItem)
  return pathname === href || pathname.startsWith(`${href}/`)
}

function MenuSection({ item, pathname, isOpen, onToggle, onLinkClick, navSuffix }: MenuSectionProps) {
  const tid = (anchor?: string) => (anchor ? panelTourElementId(anchor, navSuffix) : undefined)
  const hasChildren = item.children && item.children.length > 0
  const plainSub = item.plainSubmenu === true
  const isActive =
    item.href === pathname ||
    (item.href && pathname?.startsWith(item.href + '/')) ||
    (item.label === 'Administrar loja' && isStoreAdminPath(pathname)) ||
    (item.label === 'Atendimento' && isAtendimentoPath(pathname)) ||
    (hasChildren &&
      item.children?.some((child) => child.href && childPathActive(pathname, child.href)))
  const Icon = item.icon

  if (hasChildren) {
    return (
      <div>
        <button
          type="button"
          id={tid(item.tourAnchorId)}
          onClick={onToggle}
          className={cn(
            'group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-all duration-200',
            isActive
              ? cn(tenantPanelAccent.activeBg, 'font-medium', tenantPanelAccent.activeText)
              : 'text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800/80'
          )}
        >
          <div className="flex items-center gap-2.5">
            <Icon
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                isActive ? tenantPanelAccent.activeText : 'opacity-80'
              )}
            />
            <span>{item.label}</span>
            {item.locked && item.lockedPlanLabel ? <LockedPlanBadge label={item.lockedPlanLabel} /> : null}
          </div>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 transition-transform duration-300 ease-out',
              isOpen ? 'rotate-180' : 'rotate-0',
              isActive ? tenantPanelAccent.activeText : 'opacity-60 group-hover:opacity-90'
            )}
          />
        </button>
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-300 ease-out',
            isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          )}
        >
          <div className="overflow-hidden">
            <div
              className={cn(
                'tenant-sidebar-submenu',
                plainSub ? 'space-y-0.5 py-1.5' : 'ml-1.5 space-y-0.5 py-1'
              )}
            >
              {item.children?.map((child) => {
                const ChildIcon = child.icon
                const isChildActive =
                  !child.comingSoon && child.href ? childPathActive(pathname, child.href) : false
                if (child.comingSoon) {
                  return (
                    <span
                      key={child.label}
                      className={cn(
                        tenantSidebarSubmenuLinkClass(false, plainSub),
                        'cursor-not-allowed opacity-60'
                      )}
                      title="Em breve"
                    >
                      {!plainSub ? <ChildIcon className="h-3.5 w-3.5" /> : null}
                      <span className="flex flex-1 items-center justify-between gap-2">
                        <span>{child.label}</span>
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                          Em breve
                        </span>
                      </span>
                    </span>
                  )
                }
                if (plainSub) {
                  return (
                    <Link
                      key={child.href}
                      id={tid(child.tourAnchorId)}
                      href={child.href || '#'}
                      onClick={onLinkClick}
                      className={cn(
                        tenantSidebarSubmenuLinkClass(isChildActive, true),
                        child.locked && 'opacity-80'
                      )}
                      title={
                        child.locked && child.lockedPlanLabel
                          ? `Disponível no plano ${child.lockedPlanLabel}`
                          : undefined
                      }
                    >
                      {isChildActive ? (
                        <span
                          className="absolute left-5 top-1/2 h-1 w-1 -translate-y-1/2 rounded-full bg-blue-500"
                          aria-hidden
                        />
                      ) : null}
                      <span className="flex flex-1 items-center justify-between gap-2">
                        <span>{child.label}</span>
                        {child.locked && child.lockedPlanLabel ? (
                          <LockedPlanBadge label={child.lockedPlanLabel} />
                        ) : null}
                      </span>
                    </Link>
                  )
                }
                return (
                  <Link
                    key={child.href}
                    id={tid(child.tourAnchorId)}
                    href={child.href || '#'}
                    onClick={onLinkClick}
                    className={cn(
                      tenantSidebarSubmenuLinkClass(isChildActive, false),
                      child.locked && 'opacity-80'
                    )}
                    title={
                      child.locked && child.lockedPlanLabel
                        ? `Disponível no plano ${child.lockedPlanLabel}`
                        : undefined
                    }
                  >
                    <ChildIcon className="h-3.5 w-3.5" />
                    <span className="flex flex-1 items-center justify-between gap-2">
                      <span>{child.label}</span>
                      {child.locked && child.lockedPlanLabel ? (
                        <LockedPlanBadge label={child.lockedPlanLabel} />
                      ) : null}
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Verificação mais específica para evitar conflitos
  const isExactMatch = pathname === item.href
  const isActiveRoute = isExactMatch || (item.href && pathname?.startsWith(item.href + '/'))
  
  // Para Dashboard, usar botão ao invés de Link para evitar problemas
  if (item.href === '/tenant-dashboard') {
    return (
      <button
        type="button"
        id={tid(item.tourAnchorId)}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          window.location.href = '/tenant-dashboard'
          onLinkClick?.()
        }}
        className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-left transition-all duration-200 ${
          isActiveRoute
            ? 'bg-blue-50 font-medium text-blue-600 shadow-sm dark:bg-blue-900/20 dark:text-blue-400'
            : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
        }`}
      >
        <Icon className="h-4 w-4" />
        <span className="font-medium">{item.label}</span>
      </button>
    )
  }
  
  return (
    <Link
      id={tid(item.tourAnchorId)}
      href={item.href || '#'}
      title={
        item.locked && item.lockedPlanLabel
          ? `Disponível no plano ${item.lockedPlanLabel}`
          : undefined
      }
      className={cn(
        'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-all duration-200',
        isActiveRoute
          ? 'bg-blue-50 font-medium text-blue-600 shadow-sm dark:bg-blue-900/20 dark:text-blue-400'
          : 'text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800',
        item.locked && 'opacity-80'
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="flex flex-1 items-center justify-between gap-2 font-medium">
        <span>{item.label}</span>
        {item.locked && item.lockedPlanLabel ? <LockedPlanBadge label={item.lockedPlanLabel} /> : null}
      </span>
    </Link>
  )
}

interface TenantSidebarProps {
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  presencialEnabled?: boolean
  presencialGarcomEnabled?: boolean
  tenantSlug?: string | null
  kitchenEnabled?: boolean
  tenantScopes?: TenantScope[] | 'all'
}

export function TenantSidebar({
  isCollapsed = false,
  onToggleCollapse,
  presencialEnabled = false,
  presencialGarcomEnabled = false,
  tenantSlug = null,
  kitchenEnabled = false,
  tenantScopes = 'all',
}: TenantSidebarProps) {
  const pathname = usePathname()
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({})
  const isDesktopCollapsed = isCollapsed
  const plan = useTenantPlanCapabilities()
  const menuItems = filterMenuByScopes(
    getMenuItems(presencialEnabled, presencialGarcomEnabled, tenantSlug, kitchenEnabled, plan),
    tenantScopes
  )

  // Mantém seções abertas quando estiver em subpáginas
  React.useEffect(() => {
    if (pathname?.startsWith('/feedback')) {
      setOpenSections((prev) => ({ ...prev, Ajuda: true }))
    }
    if (isStoreAdminPath(pathname)) {
      setOpenSections((prev) => ({ ...prev, 'Administrar loja': true }))
    }
    if (isAtendimentoPath(pathname)) {
      setOpenSections((prev) => ({ ...prev, Atendimento: true }))
    }
    if (pathname?.startsWith('/menu')) {
      setOpenSections((prev) => ({ ...prev, Cardápio: true }))
    }
    if (pathname?.startsWith('/marketing') || pathname?.startsWith('/reviews') || pathname === '/indique') {
      setOpenSections((prev) => ({ ...prev, 'Disparos e Fidelização': true }))
    }
    if (
      pathname === '/tenant-dashboard' ||
      pathname === '/pdv' ||
      pathname === '/caixa'
    ) {
      setOpenSections((prev) => ({ ...prev, Operação: true }))
    }
    if (pathname?.startsWith('/reports') || pathname?.startsWith('/orders')) {
      setOpenSections((prev) => ({ ...prev, Relatórios: true }))
    }
    if (pathname?.startsWith('/presencial') || pathname?.startsWith('/garcom')) {
      setOpenSections((prev) => ({ ...prev, Salão: true }))
    }
  }, [pathname])

  const toggleSection = (label: string) => {
    setOpenSections(prev => ({
      ...prev,
      [label]: !prev[label],
    }))
  }

  const handleLinkClick = (event?: React.MouseEvent<HTMLAnchorElement>) => {
    const href = event?.currentTarget?.getAttribute('href') || ''
    if (href === '/api/auth/signout' && typeof window !== 'undefined') {
      const keysToDelete: string[] = []
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i)
        if (key?.startsWith(TRIAL_BANNER_DISMISS_PREFIX)) keysToDelete.push(key)
      }
      keysToDelete.forEach((key) => window.sessionStorage.removeItem(key))
    }
    setIsMobileOpen(false)
  }

  const handleToggleCollapse = () => {
    if (onToggleCollapse) {
      onToggleCollapse()
    }
  }

  React.useEffect(() => {
    const onOpenSection = (e: Event) => {
      const ce = e as CustomEvent<{ label?: string }>
      const label = ce.detail?.label
      if (label) setOpenSections((p) => ({ ...p, [label]: true }))
    }
    window.addEventListener(PANEL_TOUR_OPEN_SECTION, onOpenSection as EventListener)
    return () => window.removeEventListener(PANEL_TOUR_OPEN_SECTION, onOpenSection as EventListener)
  }, [])

  React.useEffect(() => {
    const openMobile = () => setIsMobileOpen(true)
    window.addEventListener('idelivery-panel-tour-open-mobile-drawer', openMobile)
    return () => window.removeEventListener('idelivery-panel-tour-open-mobile-drawer', openMobile)
  }, [])

  const sidebarContent = (navSuffix: PanelTourNavSuffix) => (
    <div className="flex h-full flex-col border-r border-gray-200 bg-[#fafafa] dark:border-gray-800 dark:bg-gray-950">
      {/* Header - único bloco para evitar duplicação */}
      <div className={`p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 overflow-hidden min-h-[60px] ${isDesktopCollapsed ? 'flex-col py-3 justify-center' : ''}`}>
        <div className={`flex-1 min-w-0 overflow-hidden ${isDesktopCollapsed ? 'hidden' : ''}`}>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white truncate">Minha Loja</h2>
        </div>
        <div className={`flex items-center gap-1 shrink-0 ${isDesktopCollapsed ? 'flex-col' : ''}`}>
          <div className="shrink-0">
            <DarkModeToggle />
          </div>
          <button
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden shrink-0 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5 text-gray-700 dark:text-gray-300" />
          </button>
          <button
            onClick={handleToggleCollapse}
            className="hidden lg:flex shrink-0 p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors items-center justify-center"
            aria-label={isDesktopCollapsed ? 'Expandir menu' : 'Recolher menu'}
            title={isDesktopCollapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {isDesktopCollapsed ? (
              <ChevronRight className="h-5 w-5 text-gray-700 dark:text-gray-300" />
            ) : (
              <ChevronLeft className="h-5 w-5 text-gray-700 dark:text-gray-300" />
            )}
          </button>
        </div>
      </div>

      <TenantSidebarMenuActions collapsed={isDesktopCollapsed} />

      {/* Menu Items */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {menuItems.map((item) => {
          if (item.children) {
            if (isDesktopCollapsed) {
              return (
                <div key={item.label} className="relative group">
                  <button
                    type="button"
                    id={item.tourAnchorId ? panelTourElementId(item.tourAnchorId, navSuffix) : undefined}
                    onClick={() => toggleSection(item.label)}
                    className={`w-full flex items-center justify-center px-3 py-2 rounded-lg transition-colors text-sm ${
                      item.children?.some(child => child.href === pathname)
                        ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                    title={item.label}
                  >
                    <item.icon className="h-4 w-4" />
                  </button>
                  <div className="hidden group-hover:block absolute left-full ml-2 top-0 z-50 bg-gray-900 dark:bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap">
                    {item.label}
                  </div>
                </div>
              )
            }
            return (
              <MenuSection
                key={item.label}
                item={item}
                pathname={pathname}
                isOpen={openSections[item.label] || false}
                onToggle={() => toggleSection(item.label)}
                onLinkClick={handleLinkClick}
                navSuffix={navSuffix}
              />
            )
          }
          if (isDesktopCollapsed) {
            if (item.href === '/tenant-dashboard') {
              return (
                <div key={item.href} className="relative group">
                  <button
                    type="button"
                    id={item.tourAnchorId ? panelTourElementId(item.tourAnchorId, navSuffix) : undefined}
                    onClick={(e) => {
                      e.preventDefault()
                      window.location.href = '/tenant-dashboard'
                      handleLinkClick()
                    }}
                    className={`w-full flex items-center justify-center px-3 py-2 rounded-lg transition-colors text-sm ${
                      pathname === item.href
                        ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                    }`}
                    title={item.label}
                  >
                    <item.icon className="h-4 w-4" />
                  </button>
                  <div className="hidden group-hover:block absolute left-full ml-2 top-0 z-50 bg-gray-900 dark:bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap">
                    {item.label}
                  </div>
                </div>
              )
            }
            return (
              <div key={item.href} className="relative group">
                <Link
                  id={item.tourAnchorId ? panelTourElementId(item.tourAnchorId, navSuffix) : undefined}
                  href={item.href || '#'}
                  onClick={handleLinkClick}
                  className={`flex items-center justify-center px-3 py-2 rounded-lg transition-colors text-sm ${
                    pathname === item.href
                      ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                  title={item.label}
                >
                  <item.icon className="h-4 w-4" />
                </Link>
                <div className="hidden group-hover:block absolute left-full ml-2 top-0 z-50 bg-gray-900 dark:bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap">
                  {item.label}
                </div>
              </div>
            )
          }
          if (item.href === '/tenant-dashboard') {
            return (
              <button
                type="button"
                key={item.href}
                id={item.tourAnchorId ? panelTourElementId(item.tourAnchorId, navSuffix) : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  window.location.href = '/tenant-dashboard'
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-sm text-left ${
                  pathname === item.href
                    ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <item.icon className="h-4 w-4" />
                <span className="font-medium">{item.label}</span>
              </button>
            )
          }
          return (
            <Link
              key={item.href}
              id={item.tourAnchorId ? panelTourElementId(item.tourAnchorId, navSuffix) : undefined}
              href={item.href || '#'}
              onClick={handleLinkClick}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-sm ${
                pathname === item.href
                  ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              <item.icon className="h-4 w-4" />
              <span className="font-medium">{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Logout */}
      <div className="p-3 border-t border-gray-200 dark:border-gray-800">
        {isDesktopCollapsed ? (
          <div className="relative group mb-2">
            <Link
              href="/meu-plano"
              onClick={handleLinkClick}
              className={`flex items-center justify-center px-3 py-2 rounded-lg transition-colors text-sm ${
                pathname === '/meu-plano'
                  ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              title="Meu Plano"
            >
              <CreditCard className="h-4 w-4" />
            </Link>
            <div className="hidden group-hover:block absolute left-full ml-2 top-0 z-50 bg-gray-900 dark:bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap">
              Meu Plano
            </div>
          </div>
        ) : (
          <Link
            href="/meu-plano"
            onClick={handleLinkClick}
            className={`mb-2 flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-sm ${
              pathname === '/meu-plano'
                ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span className="font-medium">Meu Plano</span>
          </Link>
        )}

        {isDesktopCollapsed ? (
          <div className="relative group">
            <Link
              href="/api/auth/signout"
              onClick={handleLinkClick}
              className="flex items-center justify-center px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-sm"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </Link>
            {/* Tooltip */}
            <div className="hidden group-hover:block absolute left-full ml-2 top-0 z-50 bg-gray-900 dark:bg-gray-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap">
              Sair
            </div>
          </div>
        ) : (
          <Link
            href="/api/auth/signout"
            onClick={handleLinkClick}
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-sm"
          >
            <LogOut className="h-4 w-4" />
            <span className="font-medium">Sair</span>
          </Link>
        )}
      </div>
    </div>
  )

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-white dark:bg-gray-900 rounded-lg shadow-md hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors border border-gray-200 dark:border-gray-800"
        aria-label="Abrir menu"
      >
        <Menu className="h-6 w-6 text-gray-700 dark:text-gray-300" />
      </button>

      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block h-screen fixed left-0 top-0 transition-all duration-300 z-30 ${
        isDesktopCollapsed ? 'w-16' : 'w-60'
      }`}>
        {sidebarContent('-desktop')}
      </aside>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 dark:bg-black/70 z-40"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Mobile Sidebar - Mesma estrutura do desktop */}
      <div
        className={`lg:hidden fixed top-0 left-0 h-full w-80 bg-white dark:bg-gray-900 z-50 transform transition-transform duration-300 ease-in-out shadow-xl ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent('-mobile')}
      </div>
    </>
  )
}

