'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { resolvePanelPageTitle } from '@/lib/tenant/tenant-page-title'

/** Atualiza document.title conforme a rota do painel. */
export function PanelDocumentTitle() {
  const pathname = usePathname() || '/'

  useEffect(() => {
    document.title = resolvePanelPageTitle(pathname)
  }, [pathname])

  return null
}
