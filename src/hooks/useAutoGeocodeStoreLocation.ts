'use client'

import { useEffect, useRef, useState } from 'react'
import type { TenantSettings } from '@/types/tenant-settings'
import { buildStoreAddress, hasStoreCoordinates, isValidStoreCoordinates } from '@/lib/delivery/geocode-address'

type Options = {
  settings: TenantSettings | null
  setSettings: React.Dispatch<React.SetStateAction<TenantSettings | null>>
  /** Só tenta quando modo usa mapa ou abas de raio/área */
  enabled?: boolean
}

/**
 * Preenche storeLatitude/storeLongitude a partir do endereço em Dados da loja.
 */
export function useAutoGeocodeStoreLocation({ settings, setSettings, enabled = true }: Options) {
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const attemptedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled || !settings?.id) return

    const address = buildStoreAddress(settings)
    if (!address) {
      setGeoError(null)
      return
    }

    const key = `${settings.id}:${address}`
    const coordsOk = hasStoreCoordinates(settings)

    if (coordsOk && attemptedRef.current === key) {
      setGeoError(null)
      return
    }

    if (
      !coordsOk &&
      settings.storeLatitude != null &&
      settings.storeLongitude != null &&
      !isValidStoreCoordinates(settings.storeLatitude, settings.storeLongitude)
    ) {
      setSettings((prev) =>
        prev ? { ...prev, storeLatitude: null, storeLongitude: null } : prev
      )
    }

    const prevKey = attemptedRef.current
    const force = !coordsOk || (prevKey != null && prevKey !== key)
    attemptedRef.current = key

    let cancelled = false
    setGeoLoading(true)
    setGeoError(null)

    fetch('/api/tenant/settings/auto-geocode-store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        if (data.found && data.storeLatitude != null && data.storeLongitude != null) {
          setSettings((prev) =>
            prev
              ? {
                  ...prev,
                  storeLatitude: data.storeLatitude,
                  storeLongitude: data.storeLongitude,
                }
              : prev
          )
          setGeoError(null)
        } else {
          setGeoError(data.message || 'Não foi possível localizar o endereço automaticamente.')
        }
      })
      .catch(() => {
        if (!cancelled) setGeoError('Erro ao localizar endereço.')
      })
      .finally(() => {
        if (!cancelled) setGeoLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    enabled,
    settings?.id,
    settings?.storeLatitude,
    settings?.storeLongitude,
    settings?.storeStreet,
    settings?.storeNumber,
    settings?.storeNeighborhood,
    settings?.storeCity,
    settings?.storeState,
    settings?.storeZipCode,
    setSettings,
  ])

  const refreshGeocode = async () => {
    setGeoLoading(true)
    setGeoError(null)
    attemptedRef.current = null
    try {
      const res = await fetch('/api/tenant/settings/auto-geocode-store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      })
      const data = await res.json()
      if (data.found && data.storeLatitude != null) {
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                storeLatitude: data.storeLatitude,
                storeLongitude: data.storeLongitude,
              }
            : prev
        )
        const address = settings ? buildStoreAddress(settings) : null
        if (settings?.id && address) {
          attemptedRef.current = `${settings.id}:${address}`
        }
        setGeoError(null)
      } else {
        setGeoError(data.message || 'Não foi possível localizar.')
      }
    } finally {
      setGeoLoading(false)
    }
  }

  return { geoLoading, geoError, refreshGeocode }
}
