'use client'

import { usePathname } from 'next/navigation'
import { StoreAdminPageShell } from '@/components/tenant/StoreAdminPageShell'
import { isStoreAdminPath } from '@/lib/tenant/store-admin-nav'

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()

  if (isStoreAdminPath(pathname)) {
    return <StoreAdminPageShell>{children}</StoreAdminPageShell>
  }

  return <div className="w-full">{children}</div>
}
