'use client'

import React from 'react'

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen antialiased" suppressHydrationWarning>
      {children}
    </div>
  )
}
