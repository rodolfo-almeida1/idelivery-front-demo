'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { TenantSettings } from '@/types/tenant-settings'
import { buildStoreAddress, getStoreCoords, hasStoreCoordinates } from '@/lib/delivery/geocode-address'

export type MapCenterState = {
  lat: number
  lng: number
} | null

type Options = {
  settings: TenantSettings | null
  setSettings: React.Dispatch<React.SetStateAction<TenantSettings | null>>
  enabled: boolean
}

/**
 * Centro do mapa de entrega: coordenadas da loja ou geolocalização do navegador.
 */
export function useDeliveryMapCenter({ settings, setSettings, enabled }: Options) {
  const [browserCenter, setBrowserCenter] = useState<MapCenterState>(null)
  const [browserStatus, setBrowserStatus] = useState<
    'idle' | 'prompt' | 'loading' | 'ok' | 'denied' | 'unsupported'
  >('idle')
  const attemptedBrowserRef = useRef(false)

  const storeCoords = settings ? getStoreCoords(settings) : null
  const mapCenter = storeCoords ?? browserCenter

  const requestBrowserLocation = useCallback(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setBrowserStatus('unsupported')
      return
    }
    if (storeCoords) return

    setBrowserStatus('loading')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setBrowserCenter({ lat, lng })
        setBrowserStatus('ok')
        setSettings((prev) =>
          prev ? { ...prev, storeLatitude: lat, storeLongitude: lng } : prev
        )
        void fetch('/api/tenant/settings/browser-location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lng }),
        }).catch(() => {})
      },
      () => setBrowserStatus('denied'),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 }
    )
  }, [setSettings, storeCoords])

  useEffect(() => {
    if (!enabled) return
    if (storeCoords) {
      setBrowserStatus('idle')
      return
    }
    if (attemptedBrowserRef.current) return
    attemptedBrowserRef.current = true
    setBrowserStatus('prompt')
    requestBrowserLocation()
  }, [enabled, storeCoords, requestBrowserLocation])

  const hasAddress = settings ? Boolean(buildStoreAddress(settings)) : false

  return {
    mapCenter,
    storeCoords,
    hasStoreCoordinates: Boolean(storeCoords),
    hasAddress,
    browserStatus,
    requestBrowserLocation,
  }
}
