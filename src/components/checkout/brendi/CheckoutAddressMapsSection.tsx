'use client'

import React from 'react'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import { CheckoutAddressPlacesAutocomplete } from './CheckoutAddressPlacesAutocomplete'
import { CheckoutAddressMapPicker, type CheckoutMapPosition, type ResolvedCheckoutAddress } from './CheckoutAddressMapPicker'
import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  street: string
  deliveryCity: string
  searchBiasCenter: CheckoutMapPosition
  mapPosition: CheckoutMapPosition | null
  onStreetChange: (v: string) => void
  onAutocompleteResolved: (data: ResolvedCheckoutAddress) => void
  onMapResolved: (data: ResolvedCheckoutAddress) => void
  streetInputFocusedRef: React.MutableRefObject<boolean>
}

function MapsFallback({
  street,
  onStreetChange,
  message,
}: {
  street: string
  onStreetChange: (v: string) => void
  message?: string
}) {
  const theme = useCheckoutTheme()
  return (
    <div className="space-y-3">
      {message ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {message}
        </p>
      ) : null}
      <div>
        <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
          Rua *
        </label>
        <input
          type="text"
          value={street}
          onChange={(e) => onStreetChange(e.target.value)}
          placeholder="Nome da rua"
          className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none"
          style={{
            borderColor: theme.inputBorder,
            backgroundColor: theme.inputBg,
            color: theme.textPrimary,
          }}
        />
      </div>
    </div>
  )
}

function MapsSectionInner({
  street,
  deliveryCity,
  searchBiasCenter,
  mapPosition,
  onStreetChange,
  onAutocompleteResolved,
  onMapResolved,
  streetInputFocusedRef,
}: Props) {
  const theme = useCheckoutTheme()

  return (
    <>
      <CheckoutAddressPlacesAutocomplete
        value={street}
        onChange={onStreetChange}
        cityHint={deliveryCity}
        mapCenter={searchBiasCenter}
        onPlaceResolved={onAutocompleteResolved}
        onFocus={() => {
          streetInputFocusedRef.current = true
        }}
        onBlur={() => {
          streetInputFocusedRef.current = false
        }}
      />
      <p className="mb-3 mt-2 text-xs" style={{ color: theme.textMuted }}>
        Escolha uma sugestão ou marque o ponto exato no mapa.
      </p>
      <div className="mb-5">
        <CheckoutAddressMapPicker
          mapCenter={searchBiasCenter}
          position={mapPosition}
          locateOnMount={!mapPosition}
          cityHint={deliveryCity}
          onResolved={onMapResolved}
        />
      </div>
    </>
  )
}

export function CheckoutAddressMapsSection(props: Props) {
  return (
    <ErrorBoundary
      fallback={
        <MapsFallback
          street={props.street}
          onStreetChange={props.onStreetChange}
          message="Não foi possível abrir o mapa agora. Preencha o endereço manualmente abaixo."
        />
      }
    >
      <MapsSectionInner {...props} />
    </ErrorBoundary>
  )
}
