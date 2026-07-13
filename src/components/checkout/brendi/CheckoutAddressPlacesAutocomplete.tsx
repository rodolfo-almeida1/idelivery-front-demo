'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, MapPin, Search } from 'lucide-react'
import { parseAddressComponents } from '@/lib/delivery/geocode-address'
import { hasGoogleMapsApiKey, loadGoogleMapsLibrary } from '@/lib/maps/load-google-maps'
import { useCheckoutTheme } from './CheckoutThemeContext'
import type { CheckoutMapPosition, ResolvedCheckoutAddress } from './CheckoutAddressMapPicker'

type Props = {
  value: string
  onChange: (v: string) => void
  cityHint?: string
  mapCenter?: CheckoutMapPosition | null
  onPlaceResolved: (data: ResolvedCheckoutAddress) => void
  onFocus?: () => void
  onBlur?: () => void
  disabled?: boolean
}

type PredictionItem = {
  placeId: string
  main: string
  secondary: string
}

export function CheckoutAddressPlacesAutocomplete({
  value,
  onChange,
  cityHint,
  mapCenter,
  onPlaceResolved,
  onFocus,
  onBlur,
  disabled,
}: Props) {
  const theme = useCheckoutTheme()
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [predictions, setPredictions] = useState<PredictionItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  const autocompleteServiceRef = useRef<google.maps.places.AutocompleteService | null>(null)
  const placesServiceRef = useRef<google.maps.places.PlacesService | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!hasGoogleMapsApiKey()) return
    let cancelled = false
    loadGoogleMapsLibrary('places')
      .then(() => {
        if (cancelled || typeof google === 'undefined' || !google.maps?.places) return
        autocompleteServiceRef.current = new google.maps.places.AutocompleteService()
        const div = document.createElement('div')
        placesServiceRef.current = new google.maps.places.PlacesService(div)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setError('Busca de endereço indisponível.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const refreshSession = useCallback(() => {
    sessionTokenRef.current = new google.maps.places.AutocompleteSessionToken()
  }, [])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const fetchPredictions = useCallback(
    (input: string) => {
      const service = autocompleteServiceRef.current
      if (!service || !loaded) return

      const q = input.trim()
      if (q.length < 3) {
        setPredictions([])
        setOpen(false)
        return
      }

      if (!sessionTokenRef.current) refreshSession()

      setLoading(true)
      const request: google.maps.places.AutocompletionRequest = {
        input: q,
        sessionToken: sessionTokenRef.current ?? undefined,
        componentRestrictions: { country: 'br' },
        types: ['address'],
        language: 'pt-BR',
      }

      if (mapCenter) {
        request.locationBias = new google.maps.Circle({
          center: mapCenter,
          radius: 25_000,
        })
      }

      service.getPlacePredictions(request, (results, status) => {
        setLoading(false)
        if (status !== google.maps.places.PlacesServiceStatus.OK || !results?.length) {
          setPredictions([])
          setOpen(true)
          return
        }

        const cityNorm = (cityHint ?? '').trim().toLowerCase()
        const filtered = results.filter((r) => {
          if (!cityNorm) return true
          const desc = `${r.description} ${r.structured_formatting?.secondary_text ?? ''}`.toLowerCase()
          return desc.includes(cityNorm)
        })

        const list = (filtered.length > 0 ? filtered : results).slice(0, 8).map((r) => ({
          placeId: r.place_id,
          main: r.structured_formatting?.main_text ?? r.description,
          secondary: r.structured_formatting?.secondary_text ?? '',
        }))
        setPredictions(list)
        setOpen(list.length > 0)
      })
    },
    [cityHint, loaded, mapCenter, refreshSession]
  )

  const handleInputChange = (v: string) => {
    onChange(v)
    setError(null)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchPredictions(v), 280)
  }

  const selectPrediction = (item: PredictionItem) => {
    const places = placesServiceRef.current
    if (!places) return

    setLoading(true)
    setOpen(false)
    setPredictions([])

    places.getDetails(
      {
        placeId: item.placeId,
        fields: ['address_components', 'geometry', 'formatted_address', 'name'],
        sessionToken: sessionTokenRef.current ?? undefined,
      },
      (place, status) => {
        setLoading(false)
        refreshSession()

        if (status !== google.maps.places.PlacesServiceStatus.OK || !place?.geometry?.location) {
          setError('Não foi possível carregar este endereço. Tente outra opção ou marque no mapa.')
          return
        }

        const lat = place.geometry.location.lat()
        const lng = place.geometry.location.lng()
        const parsed = parseAddressComponents(
          place.address_components as { long_name: string; short_name: string; types: string[] }[] | undefined
        )

        const street = (parsed.street ?? item.main ?? '').trim()
        const resolved: ResolvedCheckoutAddress = {
          lat,
          lng,
          street,
          number: (parsed.number ?? '').trim(),
          neighborhood: (parsed.neighborhood ?? '').trim(),
          city: (parsed.city ?? cityHint ?? '').trim(),
          formattedAddress: (place.formatted_address ?? item.main).trim(),
        }

        onChange(street)
        onPlaceResolved(resolved)
      }
    )
  }

  if (!hasGoogleMapsApiKey()) {
    return null
  }

  return (
    <div ref={containerRef} className="relative">
      <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
        Buscar endereço *
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: theme.textMuted }}
        />
        <input
          type="text"
          value={value}
          disabled={disabled || !loaded}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => {
            onFocus?.()
            if (predictions.length > 0) setOpen(true)
            if (!sessionTokenRef.current) refreshSession()
          }}
          onBlur={() => {
            onBlur?.()
          }}
          placeholder={loaded ? 'Digite rua, avenida ou local…' : 'Carregando busca…'}
          autoComplete="off"
          className="w-full rounded-xl border py-2.5 pl-10 pr-10 text-sm outline-none"
          style={{
            borderColor: theme.inputBorder,
            backgroundColor: theme.inputBg,
            color: theme.textPrimary,
          }}
        />
        {loading ? (
          <Loader2
            className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin"
            style={{ color: theme.accentColor }}
          />
        ) : null}
      </div>

      {open && predictions.length > 0 ? (
        <ul
          className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border shadow-lg"
          style={{ borderColor: theme.cardBorder, backgroundColor: theme.cardBg }}
        >
          {predictions.map((p) => (
            <li key={p.placeId}>
              <button
                type="button"
                onClick={() => selectPrediction(p)}
                className="flex w-full gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:opacity-90"
                style={{ color: theme.textPrimary }}
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                <span>
                  <span className="block font-medium">{p.main}</span>
                  {p.secondary ? (
                    <span className="block text-xs" style={{ color: theme.textMuted }}>
                      {p.secondary}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {open && !loading && predictions.length === 0 && value.trim().length >= 3 ? (
        <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>
          Nenhum resultado. Ajuste o texto ou marque no mapa abaixo.
        </p>
      ) : null}

      {error ? <p className="mt-1 text-xs text-amber-600">{error}</p> : null}
    </div>
  )
}
