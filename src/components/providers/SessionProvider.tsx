'use client'

import { SessionProvider as NextAuthSessionProvider } from 'next-auth/react'
import { ReactNode } from 'react'
import { NativeBootstrap } from '@/components/providers/NativeBootstrap'

export function SessionProvider({ children, tenantId }: { children: ReactNode, tenantId?: string }) {
  return (
    <NextAuthSessionProvider>
      <NativeBootstrap />
      {tenantId && <input type="hidden" id="current-tenant-id" value={tenantId} />}
      {children}
    </NextAuthSessionProvider>
  )
}
