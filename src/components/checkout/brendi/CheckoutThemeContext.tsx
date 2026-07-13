'use client'

import { createContext, useContext } from 'react'
import {
  resolvePublicMenuTheme,
  type PublicMenuTheme,
} from '@/lib/menu/public-menu-theme'

const CheckoutThemeContext = createContext<PublicMenuTheme>(
  resolvePublicMenuTheme(null)
)

export function CheckoutThemeProvider({
  theme,
  children,
}: {
  theme: PublicMenuTheme
  children: React.ReactNode
}) {
  return (
    <CheckoutThemeContext.Provider value={theme}>{children}</CheckoutThemeContext.Provider>
  )
}

export function useCheckoutTheme() {
  return useContext(CheckoutThemeContext)
}

export { resolvePublicMenuTheme, type PublicMenuTheme }
