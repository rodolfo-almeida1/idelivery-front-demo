'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, MapPin, Search } from 'lucide-react'
import { parseAddressComponents } from '@/lib/delivery/geocode-address'
import { hasGoogleMapsApiKey, loadGoogleMapsLibrary } from '@/lib/maps/load-google-maps'

export type ResolvedStoreAddress = {
  lat: number
  lng: number
  street: string
  number: string
  neighborhood: string
  city: string
  state: string
  zipCode?: string
  formattedAddress: string
}

type PredictionItem = {
  placeId: string
  main: string
  secondary: string
  full: string
}

type Props = {
  value: string
  onChange: (v: string) => void
  onPlaceResolved: (data: ResolvedStoreAddress) => void
  disabled?: boolean
  placeholder?: string
}

export function StoreAddressPlacesAutocomplete({
  value,
  onChange,
  onPlaceResolved,
  disabled,
  placeholder = 'Digite o endereço da loja',
}: Props) {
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

  const refreshSession = useCallback(() => {
    if (typeof google === 'undefined' || !google.maps?.places) return
    sessionTokenRef.current = new google.maps.places.AutocompleteSessionToken()
  }, [])

  useEffect(() => {
    if (!hasGoogleMapsApiKey()) return
    let cancelled = false
    loadGoogleMapsLibrary('places')
      .then(() => {
        if (cancelled || typeof google === 'undefined' || !google.maps?.places) return
        autocompleteServiceRef.current = new google.maps.places.AutocompleteService()
        const div = document.createElement('div')
        placesServiceRef.current = new google.maps.places.PlacesService(div)
        refreshSession()
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setError('Busca de endereço indisponível no momento.')
      })
    return () => {
      cancelled = true
    }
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
      service.getPlacePredictions(
        {
          input: q,
          sessionToken: sessionTokenRef.current ?? undefined,
          componentRestrictions: { country: 'br' },
          types: ['address'],
          language: 'pt-BR',
        },
        (results, status) => {
          setLoading(false)
          if (status !== google.maps.places.PlacesServiceStatus.OK || !results?.length) {
            setPredictions([])
            setOpen(true)
            return
          }

          const list = results.slice(0, 8).map((r) => ({
            placeId: r.place_id,
            main: r.structured_formatting?.main_text ?? r.description,
            secondary: r.structured_formatting?.secondary_text ?? '',
            full: r.description,
          }))
          setPredictions(list)
          setOpen(list.length > 0)
        }
      )
    },
    [loaded, refreshSession]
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
          setError('Não foi possível carregar este endereço. Tente outra opção.')
          return
        }

        const lat = place.geometry.location.lat()
        const lng = place.geometry.location.lng()
        const parsed = parseAddressComponents(
          place.address_components as { long_name: string; short_name: string; types: string[] }[] | undefined
        )
        const zipCode =
          place.address_components
            ?.find((c) => c.types.includes('postal_code'))
            ?.long_name?.trim() ?? ''

        const street = (parsed.street ?? item.main ?? '').trim()
        const resolved: ResolvedStoreAddress = {
          lat,
          lng,
          street,
          number: (parsed.number ?? '').trim(),
          neighborhood: (parsed.neighborhood ?? '').trim(),
          city: (parsed.city ?? '').trim(),
          state: (parsed.state ?? '').trim(),
          zipCode: zipCode || undefined,
          formattedAddress: (place.formatted_address ?? item.full).trim(),
        }

        onChange(street || item.main)
        onPlaceResolved(resolved)
      }
    )
  }

  if (!hasGoogleMapsApiKey()) {
    return (
      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
        Busca automática de endereço indisponível. Preencha manualmente os campos abaixo.
      </p>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <label className="mb-1.5 block text-sm font-medium text-zinc-300">Digite o endereço</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={value}
          disabled={disabled || !loaded}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => {
            if (predictions.length > 0) setOpen(true)
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 py-3 pl-10 pr-10 text-sm text-white outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
          autoComplete="off"
        />
        {loading ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-500" />
        ) : null}
      </div>

      {error ? <p className="mt-2 text-xs text-amber-400">{error}</p> : null}

      {open && predictions.length > 0 ? (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
          {predictions.map((item) => (
            <li key={item.placeId}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectPrediction(item)}
                className="flex w-full gap-3 border-b border-zinc-800 px-3 py-3 text-left transition hover:bg-zinc-800/80 last:border-b-0"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <span>
                  <span className="block text-sm font-medium text-white">{item.main}</span>
                  {item.secondary ? (
                    <span className="block text-xs text-zinc-400">{item.secondary}</span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {open && !loading && predictions.length === 0 && value.trim().length >= 3 ? (
        <p className="absolute z-30 mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
          Nenhum endereço encontrado. Tente incluir rua, bairro ou cidade.
        </p>
      ) : null}
    </div>
  )
}
