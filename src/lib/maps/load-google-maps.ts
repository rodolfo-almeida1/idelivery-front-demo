import { importLibrary, setOptions } from '@googlemaps/js-api-loader'

export type GoogleMapsLibrary = 'maps' | 'places' | 'geocoding' | 'marker' | 'drawing'

let optionsConfigured = false
const libraryPromises = new Map<GoogleMapsLibrary, Promise<unknown>>()

export function getGoogleMapsApiKey(): string {
  return typeof window !== 'undefined' ? (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '') : ''
}

export function hasGoogleMapsApiKey(): boolean {
  return getGoogleMapsApiKey().length > 0
}

function ensureOptions(): void {
  const key = getGoogleMapsApiKey()
  if (!key) {
    throw new Error('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY não configurada')
  }
  if (!optionsConfigured) {
    setOptions({ key, v: 'weekly' })
    optionsConfigured = true
  }
}

/** Carrega bibliotecas do Google Maps uma vez (evita corrida entre mapa e autocomplete). */
export function loadGoogleMapsLibrary(library: GoogleMapsLibrary): Promise<unknown> {
  ensureOptions()
  const existing = libraryPromises.get(library)
  if (existing) return existing

  const promise = importLibrary(library).catch((err) => {
    libraryPromises.delete(library)
    throw err
  })
  libraryPromises.set(library, promise)
  return promise
}

export function preloadCheckoutMapsLibraries(): void {
  if (!hasGoogleMapsApiKey()) return
  void loadGoogleMapsLibrary('maps').catch(() => {})
  void loadGoogleMapsLibrary('places').catch(() => {})
}
