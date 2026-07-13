'use client'

import { useTenantId } from '@/contexts/TenantContext'
import { useState, useEffect } from 'react'
import { DOMAINS } from '@/lib/constants/domains'

export function useTenantUrl() {
  const tenantId = useTenantId()
  const [baseUrl, setBaseUrl] = useState('')

  useEffect(() => {
    if (typeof window !== 'undefined' && tenantId) {
      // Obter URL base do tenant
      const host = window.location.host
      const protocol = window.location.protocol
      
      // Se estiver em painel.idelivery.app, usar o padrão de cardápio público
      const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || 'painel.idelivery.app'
      const menuDomain = DOMAINS.MENU
      
      if (host.includes(appDomain) || host.includes('idelivery.app')) {
        // Buscar slug do tenant
        fetch('/api/tenant/slug')
          .then(res => res.json())
          .then(data => {
            if (data.slug) {
              // Cardápio público sempre em HTTPS no domínio do menu
              setBaseUrl(`https://${menuDomain}/${data.slug}`)
            } else {
              setBaseUrl(`${protocol}//${host}`)
            }
          })
          .catch(() => {
            setBaseUrl(`${protocol}//${host}`)
          })
      } else {
        setBaseUrl(`${protocol}//${host}`)
      }
    }
  }, [tenantId])

  return baseUrl
}

