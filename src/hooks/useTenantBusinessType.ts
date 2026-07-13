'use client'

import { useEffect, useState } from 'react'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'

/**
 * Tipo de negócio do tenant: contexto do layout (SSR) + refresh via API
 * (útil após salvar em Personalizar sem recarregar a página inteira).
 */
export function useTenantBusinessType() {
  const { businessType: fromContext } = useTenantPrintPrefs()
  const [fetchedType, setFetchedType] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void fetch('/api/tenant/settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setFetchedType(typeof data.businessType === 'string' ? data.businessType : null)
      })
      .catch(() => {
        if (!cancelled) setFetchedType(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const businessType = fetchedType !== undefined ? fetchedType : fromContext

  return {
    businessType,
    isSalgateria: businessType === 'SALGATERIA',
    isResolved: fetchedType !== undefined || fromContext !== null,
  }
}
