'use client'

import { ReactNode } from 'react'
import { SessionProvider } from 'next-auth/react'
import { Toaster } from 'sonner'
import { NativeBootstrap } from '@/components/providers/NativeBootstrap'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <NativeBootstrap />
      {children}
      <Toaster richColors position="top-right" />
    </SessionProvider>
  )
}
