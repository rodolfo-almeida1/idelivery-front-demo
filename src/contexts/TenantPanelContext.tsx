'use client'

import { createContext, useContext } from 'react'

export type TenantPanelAnnouncement = {
  id: string
  title: string
  message: string
  type: string
}

const TenantPanelContext = createContext<TenantPanelAnnouncement[]>([])

export function TenantPanelProvider({
  announcements,
  children,
}: {
  announcements: TenantPanelAnnouncement[]
  children: React.ReactNode
}) {
  return <TenantPanelContext.Provider value={announcements}>{children}</TenantPanelContext.Provider>
}

export function useTenantPanelAnnouncements() {
  return useContext(TenantPanelContext)
}
