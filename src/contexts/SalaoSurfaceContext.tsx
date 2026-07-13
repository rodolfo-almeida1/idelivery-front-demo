'use client'

import { createContext, useContext } from 'react'

/** `waiter-native`: legado — modais contidos (app garçom é React Native separado). */
export type SalaoUISurface = 'default' | 'waiter-native'

const SalaoSurfaceContext = createContext<SalaoUISurface>('default')

export function SalaoSurfaceProvider({
  value,
  children,
}: {
  value: SalaoUISurface
  children: React.ReactNode
}) {
  return (
    <SalaoSurfaceContext.Provider value={value}>{children}</SalaoSurfaceContext.Provider>
  )
}

export function useSalaoSurface(): SalaoUISurface {
  return useContext(SalaoSurfaceContext)
}

export function isWaiterNativeSurface(surface: SalaoUISurface): boolean {
  return surface === 'waiter-native'
}
