'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  STORE_ADMIN_NAV,
  isStoreAdminNavItemActive,
} from '@/lib/tenant/store-admin-nav'
import { cn } from '@/lib/utils'
import { tenantPanelTabLinkClass } from '@/lib/tenant/tenant-panel-styles'

export function StoreAdminTabBar({ className }: { className?: string }) {
  const pathname = usePathname() || ''

  return (
    <nav
      className={cn(
        'flex gap-1 overflow-x-auto border-b border-gray-200/80 bg-gray-50/50 px-1 pt-1 scrollbar-hide dark:border-gray-800 dark:bg-gray-900/50',
        className
      )}
      aria-label="Administrar loja"
    >
      {STORE_ADMIN_NAV.map((item) => {
        const active = isStoreAdminNavItemActive(pathname, item)
        return (
          <Link key={item.href} href={item.href} className={tenantPanelTabLinkClass(active)}>
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
