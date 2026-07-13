'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  CreditCard,
  Settings,
  Link2,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Bell,
  Wallet,
  History,
  UserPlus,
  Inbox,
  Megaphone,
  Store,
  Bike,
} from 'lucide-react'
import { DarkModeToggle } from '@/components/shared/DarkModeToggle'
import { Logo } from '@/components/shared/Logo'
import { URLS } from '@/lib/constants/domains'

interface MenuItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
}

interface MenuSection {
  title: string
  items: MenuItem[]
}

const menuSections: MenuSection[] = [
  {
    title: 'Visão Geral',
    items: [
      { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Comercial',
    items: [
      { label: 'Marketing', href: '/admin/marketing', icon: Megaphone },
      { label: 'CRM Comercial', href: '/admin/crm', icon: Users },
      { label: 'Afiliados', href: '/admin/affiliates', icon: UserPlus },
    ],
  },
  {
    title: 'Operação',
    items: [
      { label: 'Lojistas', href: '/admin/tenants', icon: Store },
      { label: 'Pedidos', href: '/admin/orders', icon: ShoppingBag },
      { label: 'Entregadores', href: URLS.ENTREGAS, icon: Bike },
      { label: 'Avisos Globais', href: '/admin/announcements', icon: Bell },
      { label: 'Feedback', href: '/admin/tenant-feedback', icon: Inbox },
    ],
  },
  {
    title: 'Financeiro',
    items: [
      { label: 'Assinaturas', href: '/admin/subscriptions', icon: CreditCard },
      { label: 'Saques', href: '/admin/withdrawals', icon: Wallet },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { label: 'Integrações', href: '/admin/integrations', icon: Link2 },
      { label: 'Uso IA/WhatsApp', href: '/admin/usage', icon: BarChart3 },
      { label: 'Logs', href: '/admin/logs', icon: History },
      { label: 'Configurações', href: '/admin/settings', icon: Settings },
    ],
  },
]

export function AdminSidebar({
  isCollapsed = false,
  onToggleCollapse,
  pendingBadges,
}: {
  isCollapsed?: boolean
  onToggleCollapse?: () => void
  pendingBadges?: {
    withdrawals?: number
    feedback?: number
    crm?: number
    affiliates?: number
  }
}) {
  const pathname = usePathname()
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  const getBadge = (href: string): number | undefined => {
    if (!pendingBadges) return undefined
    if (href === '/admin/withdrawals') return pendingBadges.withdrawals
    if (href === '/admin/tenant-feedback') return pendingBadges.feedback
    if (href === '/admin/crm') return pendingBadges.crm
    if (href === '/admin/affiliates') return pendingBadges.affiliates
    return undefined
  }

  const renderNavItem = (item: MenuItem) => {
    const isExternal = item.href.startsWith('http')
    const isActive =
      !isExternal &&
      (pathname === item.href || (item.href !== '/admin' && pathname.startsWith(`${item.href}/`)))
    const Icon = item.icon
    const badge = getBadge(item.href)

    const className = `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group ${
      isActive
        ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20'
        : 'hover:bg-slate-800 hover:text-white'
    }`

    const inner = (
      <>
        <div className="relative flex-shrink-0">
          <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-400'}`} />
          {badge != null && badge > 0 && (
            <span className="absolute -top-1.5 -right-1.5 h-4 min-w-[16px] px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </div>
        {!isCollapsed && (
          <span className={`font-medium text-sm flex-1 ${isActive ? '' : 'text-slate-300'}`}>
            {item.label}
          </span>
        )}
        {!isCollapsed && badge != null && badge > 0 && (
          <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </>
    )

    if (isExternal) {
      return (
        <a
          key={item.href}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setIsMobileOpen(false)}
          className={className}
          title={isCollapsed ? item.label : ''}
        >
          {inner}
        </a>
      )
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setIsMobileOpen(false)}
        className={className}
        title={isCollapsed ? item.label : ''}
      >
        {inner}
      </Link>
    )
  }

  const sidebarContent = (
    <div className="h-full flex flex-col bg-slate-900 text-slate-300 border-r border-slate-800">
      {/* Header */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <Link href="/admin/dashboard" className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center w-full' : ''}`}>
          {!isCollapsed ? (
            <Logo variant="full" size="md" onDarkBackground className="max-h-9 w-auto max-w-[200px]" />
          ) : (
            <Logo variant="icon" size="md" onDarkBackground />
          )}
        </Link>

        <button
          onClick={onToggleCollapse}
          className="hidden lg:block p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
        >
          {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>

        <button
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      {/* Menu com seções — min-h-0 garante scroll */}
      <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 space-y-4">
        {menuSections.map((section) => (
          <div key={section.title}>
            {!isCollapsed && (
              <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500 select-none">
                {section.title}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map(renderNavItem)}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-slate-800 space-y-1">
        <div className={`flex items-center gap-3 px-3 py-2 ${isCollapsed ? 'justify-center' : ''}`}>
          <DarkModeToggle />
          {!isCollapsed && <span className="text-xs font-medium text-slate-400">Tema</span>}
        </div>

        <Link
          href="/api/auth/signout"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-slate-400 hover:bg-red-900/20 hover:text-red-400 transition-colors ${isCollapsed ? 'justify-center' : ''}`}
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          {!isCollapsed && <span className="font-medium text-sm">Sair do Master</span>}
        </Link>
      </div>
    </div>
  )

  return (
    <>
      <button
        onClick={() => setIsMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-slate-900 text-white rounded-lg shadow-xl border border-slate-800"
      >
        <Menu size={24} />
      </button>

      <aside className={`hidden lg:block h-screen fixed left-0 top-0 transition-all duration-300 z-30 ${isCollapsed ? 'w-16' : 'w-64'}`}>
        {sidebarContent}
      </aside>

      {isMobileOpen && (
        <div className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40" onClick={() => setIsMobileOpen(false)} />
      )}

      <div className={`lg:hidden fixed top-0 left-0 h-full w-72 bg-slate-900 z-50 transform transition-transform duration-300 ease-in-out ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {sidebarContent}
      </div>
    </>
  )
}
