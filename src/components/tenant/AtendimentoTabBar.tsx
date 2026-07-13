'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ATENDIMENTO_NAV, isAtendimentoNavItemActive } from '@/lib/tenant/atendimento-nav'
import { cn } from '@/lib/utils'
import { tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'

export function AtendimentoTabBar({ className }: { className?: string }) {
  const pathname = usePathname() || ''

  return (
    <nav
      className={cn(
        'flex gap-1 overflow-x-auto border-b border-gray-200/80 bg-gray-50/50 px-1 pt-1 scrollbar-hide dark:border-gray-800 dark:bg-gray-900/50',
        className
      )}
      aria-label="Atendimento WhatsApp"
    >
      {ATENDIMENTO_NAV.map((item) => {
        const active = isAtendimentoNavItemActive(pathname, item)
        return (
          <Link key={item.href} href={item.href} className={tenantPanelTabLinkClass(active)}>
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
