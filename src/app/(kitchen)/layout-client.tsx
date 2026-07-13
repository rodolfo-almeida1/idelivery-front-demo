'use client'

import { PanelDocumentTitle } from '@/components/tenant/PanelDocumentTitle'

export function KitchenLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PanelDocumentTitle />
      {children}
    </>
  )
}
