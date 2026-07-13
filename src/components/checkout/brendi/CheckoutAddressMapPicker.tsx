'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Crosshair, Loader2, MapPin } from 'lucide-react'
import { loadGoogleMapsLibrary, hasGoogleMapsApiKey } from '@/lib/maps/load-google-maps'
import { useCheckoutTheme } from './CheckoutThemeContext'

export type CheckoutMapPosition = { lat: number; lng: number }

export type ResolvedCheckoutAddress = {
  lat: number
  lng: number
  street: string
  number: string
  neighborhood: string
  city: string
  formattedAddress: string
}

type Props = {
  mapCenter: CheckoutMapPosition
  position: CheckoutMapPosition | null
  cityHint?: string
  /** Sem endereço salvo: centraliza no GPS do cliente ao abrir o mapa */
  locateOnMount?: boolean
  onResolved: (data: ResolvedCheckoutAddress) => void
}

const DEFAULT_CENTER: CheckoutMapPosition = { lat: -8.0476, lng: -34.877 }

export function CheckoutAddressMapPicker({
  mapCenter,
  position,
  cityHint,
  locateOnMount = true,
  onResolved,
}: Props) {
  const theme = useCheckoutTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const markerRef = useRef<google.maps.Marker | null>(null)
  const locateOnMountDoneRef = useRef(false)
  const mapInitializedRef = useRef(false)
  const onResolvedRef = useRef(onResolved)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  onResolvedRef.current = onResolved

  useEffect(() => {
    if (!hasGoogleMapsApiKey()) {
      setError('Mapa indisponível no momento.')
      return
    }
    let cancelled = false
    loadGoogleMapsLibrary('maps')
      .then(() => {
        if (!cancelled) setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setError('Não foi possível carregar o mapa.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const resolvePosition = useCallback(
    async (pos: CheckoutMapPosition) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(
          `/api/delivery/reverse-geocode?lat=${encodeURIComponent(pos.lat)}&lng=${encodeURIComponent(pos.lng)}`
        )
        const data = await res.json()
        if (!data.found) {
          setError('Não foi possível identificar o endereço neste ponto. Ajuste o marcador.')
          return
        }
        const resolved: ResolvedCheckoutAddress = {
          lat: data.lat,
          lng: data.lng,
          street: String(data.street ?? '').trim(),
          number: String(data.number ?? '').trim(),
          neighborhood: String(data.neighborhood ?? '').trim(),
          city: String(data.city ?? cityHint ?? '').trim(),
          formattedAddress: String(data.formattedAddress ?? '').trim(),
        }
        setPreview(resolved.formattedAddress || [resolved.street, resolved.number, resolved.neighborhood, resolved.city].filter(Boolean).join(', '))
        onResolvedRef.current(resolved)
      } catch {
        setError('Erro ao buscar endereço. Tente novamente.')
      } finally {
        setLoading(false)
      }
    },
    [cityHint]
  )

  const setMarkerPosition = useCallback(
    (pos: CheckoutMapPosition, resolve = true) => {
      const map = mapRef.current
      if (!map) return
      if (markerRef.current) {
        markerRef.current.setPosition(pos)
      } else if (typeof google !== 'undefined' && google.maps?.Marker) {
        markerRef.current = new google.maps.Marker({
          map,
          position: pos,
          draggable: true,
          title: 'Seu endereço',
          ...(google.maps.Animation ? { animation: google.maps.Animation.DROP } : {}),
        })
        markerRef.current.addListener('dragend', () => {
          const p = markerRef.current?.getPosition()
          if (p) void resolvePosition({ lat: p.lat(), lng: p.lng() })
        })
      }
      map.panTo(pos)
      const z = map.getZoom() ?? 16
      if (z < 17) map.setZoom(17)
      if (resolve) void resolvePosition(pos)
    },
    [resolvePosition]
  )

  const requestMyLocation = useCallback(
    (resolveAddress = true) => {
      if (!navigator.geolocation) {
        setError('Seu navegador não suporta localização.')
        return
      }
      setLoading(true)
      setError(null)
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setMarkerPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude }, resolveAddress)
        },
        () => {
          setLoading(false)
          setError('Permita o acesso à localização ou marque o ponto no mapa.')
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      )
    },
    [setMarkerPosition]
  )

  // Inicializa o mapa uma vez após layout (evita erro com div 0px e loop GPS ↔ geocode).
  useEffect(() => {
    if (!loaded || mapInitializedRef.current) return

    let cancelled = false
    let raf2 = 0

    const initMap = () => {
      if (cancelled || mapInitializedRef.current) return
      const el = containerRef.current
      if (!el || typeof google === 'undefined' || !google.maps?.Map) return

      const rect = el.getBoundingClientRect()
      if (rect.width < 8 || rect.height < 8) {
        raf2 = requestAnimationFrame(initMap)
        return
      }

      try {
        mapInitializedRef.current = true
        const center = position ?? mapCenter ?? DEFAULT_CENTER
        const map = new google.maps.Map(el, {
          center,
          zoom: position ? 17 : 15,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: 'greedy',
        })
        mapRef.current = map

        map.addListener('click', (e: google.maps.MapMouseEvent) => {
          const lat = e.latLng?.lat()
          const lng = e.latLng?.lng()
          if (lat == null || lng == null) return
          setMarkerPosition({ lat, lng })
        })

        if (position) {
          setMarkerPosition(position, false)
        } else if (locateOnMount && !locateOnMountDoneRef.current) {
          locateOnMountDoneRef.current = true
          requestMyLocation(true)
        }
      } catch {
        mapInitializedRef.current = false
        setError('Não foi possível exibir o mapa. Use a busca de endereço acima.')
      }
    }

    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(initMap)
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [loaded, mapCenter, position, locateOnMount, setMarkerPosition, requestMyLocation])

  useEffect(() => {
    return () => {
      mapInitializedRef.current = false
      locateOnMountDoneRef.current = false
      mapRef.current = null
      markerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!loaded || !position || !mapRef.current) return
    setMarkerPosition(position, false)
  }, [position?.lat, position?.lng, loaded, setMarkerPosition])

  useEffect(() => {
    if (!loaded || !mapRef.current || position) return
    mapRef.current.panTo(mapCenter)
  }, [mapCenter.lat, mapCenter.lng, loaded, position])

  if (error && !loaded) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {error}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => requestMyLocation(true)}
          disabled={loading || !loaded}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: theme.accentColor }}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          Usar minha localização
        </button>
      </div>
      <p className="text-xs" style={{ color: theme.textMuted }}>
        Toque no mapa ou arraste o marcador para ajustar o ponto exato da entrega.
      </p>

      <div className="relative overflow-hidden rounded-2xl border" style={{ borderColor: theme.cardBorder }}>
        {!loaded && (
          <div className="flex h-[220px] items-center justify-center bg-gray-100 dark:bg-gray-800">
            <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
          </div>
        )}
        <div ref={containerRef} className={loaded ? 'h-[220px] w-full' : 'hidden'} />
        {loading && loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20">
            <Loader2 className="h-8 w-8 animate-spin text-white" />
          </div>
        )}
      </div>

      {preview ? (
        <div
          className="flex gap-2 rounded-xl px-3 py-2.5 text-sm"
          style={{ backgroundColor: `${theme.accentColor}14`, color: theme.textPrimary }}
        >
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
          <span>{preview}</span>
        </div>
      ) : null}

      {error ? <p className="text-xs text-amber-600">{error}</p> : null}
    </div>
  )
}
