'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MARKETING_DISPAROS_TABS } from '@/lib/marketing/disparos-nav'
import { tenantPanelShellClass, tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'
import { cn } from '@/lib/utils'

export function MarketingDisparosShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="w-full space-y-4">
      <div className={cn(tenantPanelShellClass, 'overflow-hidden')}>
        <nav
          className="flex gap-0 overflow-x-auto border-b border-gray-200/80 px-2 dark:border-gray-800 sm:px-4"
          aria-label="Disparos e fidelização"
        >
          {MARKETING_DISPAROS_TABS.map((tab) => {
            const active = pathname?.startsWith(tab.href)
            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={tenantPanelTabLinkClass(Boolean(active))}
              >
                {tab.label}
              </Link>
            )
          })}
        </nav>
        <div className="min-w-0 p-4 sm:p-6">{children}</div>
      </div>
    </div>
  )
}
