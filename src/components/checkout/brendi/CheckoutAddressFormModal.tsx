'use client'

import { useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useCheckoutTheme } from './CheckoutThemeContext'
import type { CheckoutMapPosition, ResolvedCheckoutAddress } from './CheckoutAddressMapPicker'
import { CheckoutAddressMapsSection } from './CheckoutAddressMapsSection'
import { hasStoreCoordinates } from '@/lib/delivery/geocode-address'

type Props = {
  open: boolean
  onClose: () => void
  cityLabel: string
  deliveryCity: string
  mapCenter: CheckoutMapPosition | null
  mapPosition: CheckoutMapPosition | null
  street: string
  number: string
  complement: string
  neighborhood: string
  reference: string
  nickname: string
  isDefault: boolean
  neighborhoodSuggestions: string[]
  loadingNeighborhoods: boolean
  onStreetChange: (v: string) => void
  onNumberChange: (v: string) => void
  onComplementChange: (v: string) => void
  onNeighborhoodChange: (v: string) => void
  onReferenceChange: (v: string) => void
  onNicknameChange: (v: string) => void
  onDefaultChange: (v: boolean) => void
  onMapResolved: (data: ResolvedCheckoutAddress, options?: { updateStreet?: boolean }) => void
  onSave: () => void
  zoneWarning?: string | null
  checkoutAddressMapEnabled?: boolean
}

export function CheckoutAddressFormModal({
  open,
  onClose,
  cityLabel,
  deliveryCity,
  mapCenter,
  mapPosition,
  street,
  number,
  complement,
  neighborhood,
  reference,
  nickname,
  isDefault,
  neighborhoodSuggestions,
  loadingNeighborhoods,
  onStreetChange,
  onNumberChange,
  onComplementChange,
  onNeighborhoodChange,
  onReferenceChange,
  onNicknameChange,
  onDefaultChange,
  onMapResolved,
  onSave,
  zoneWarning,
  checkoutAddressMapEnabled = true,
}: Props) {
  const theme = useCheckoutTheme()
  const [showNeighborhoodSuggestions, setShowNeighborhoodSuggestions] = useState(false)
  const streetInputFocusedRef = useRef(false)
  const mapsEnabled =
    checkoutAddressMapEnabled && Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)

  /** Viés da busca/mapa: loja (estável). Não usar GPS do cliente aqui — mudava a cada reverse-geocode e recriava o mapa. */
  const searchBiasCenter = useMemo(() => {
    if (mapCenter && hasStoreCoordinates({ storeLatitude: mapCenter.lat, storeLongitude: mapCenter.lng })) {
      return mapCenter
    }
    return { lat: -8.0476, lng: -34.877 }
  }, [mapCenter])

  const handlePlaceResolved = (
    data: ResolvedCheckoutAddress,
    options?: { updateStreet?: boolean }
  ) => {
    onMapResolved(data, options)
    if (data.number) onNumberChange(data.number)
    if (data.neighborhood) onNeighborhoodChange(data.neighborhood)
  }

  const handleMapResolved = (data: ResolvedCheckoutAddress) => {
    handlePlaceResolved(data, { updateStreet: !streetInputFocusedRef.current })
  }

  const handleAutocompleteResolved = (data: ResolvedCheckoutAddress) => {
    handlePlaceResolved(data, { updateStreet: true })
  }

  if (!open) return null

  const canSave = street.trim().length >= 3 && neighborhood.trim().length >= 1

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Fechar" />
      <div
        className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl"
        style={{ backgroundColor: theme.cardBg }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold" style={{ color: theme.textPrimary }}>
            Onde entregar?
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2"
            style={{ color: theme.textMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="mb-4 rounded-xl px-4 py-3 text-sm font-medium"
          style={{ backgroundColor: `${theme.accentColor}18`, color: theme.textPrimary }}
        >
          {cityLabel}
        </div>

        {mapsEnabled ? (
          <CheckoutAddressMapsSection
            street={street}
            deliveryCity={deliveryCity}
            searchBiasCenter={searchBiasCenter}
            mapPosition={mapPosition}
            onStreetChange={onStreetChange}
            onAutocompleteResolved={handleAutocompleteResolved}
            onMapResolved={handleMapResolved}
            streetInputFocusedRef={streetInputFocusedRef}
          />
        ) : (
          <Field label="Rua *" value={street} onChange={onStreetChange} placeholder="Nome da rua" />
        )}

        <div className="space-y-3">
          {!mapsEnabled ? null : (
            <p
              className="text-center text-xs font-medium uppercase tracking-wide"
              style={{ color: theme.textMuted }}
            >
              Complementar endereço
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Número" value={number} onChange={onNumberChange} placeholder="Ex: 25" />
            <Field label="Complemento" value={complement} onChange={onComplementChange} placeholder="Apto, bloco…" />
          </div>
          <div className="relative">
            <Field
              label="Bairro *"
              value={neighborhood}
              onChange={(v) => {
                onNeighborhoodChange(v)
                setShowNeighborhoodSuggestions(true)
              }}
              placeholder="Seu bairro"
            />
            {loadingNeighborhoods && (
              <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>
                Carregando bairros…
              </p>
            )}
            {showNeighborhoodSuggestions && neighborhoodSuggestions.length > 0 && (
              <div
                className="absolute z-10 mt-1 max-h-40 w-full overflow-y-auto rounded-xl border shadow-lg"
                style={{
                  borderColor: theme.cardBorder,
                  backgroundColor: theme.cardBg,
                }}
              >
                {neighborhoodSuggestions.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      onNeighborhoodChange(b)
                      setShowNeighborhoodSuggestions(false)
                    }}
                    className="block w-full px-4 py-2 text-left text-sm"
                    style={{ color: theme.textPrimary }}
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Field label="Ponto de referência" value={reference} onChange={onReferenceChange} placeholder="Próximo ao…" />
          <Field label="Apelido" value={nickname} onChange={onNicknameChange} placeholder="Ex.: Casa, Trabalho" />
          <label className="flex items-center gap-2 text-sm" style={{ color: theme.textSecondary }}>
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => onDefaultChange(e.target.checked)}
              className="h-4 w-4 rounded"
              style={{ accentColor: theme.accentColor }}
            />
            Definir como endereço padrão
          </label>
        </div>

        {zoneWarning ? <p className="mt-3 text-sm text-amber-600">{zoneWarning}</p> : null}

        <button
          type="button"
          disabled={!canSave}
          onClick={onSave}
          className="mt-5 flex min-h-[48px] w-full items-center justify-center rounded-2xl text-base font-bold text-white disabled:opacity-45"
          style={{ backgroundColor: theme.accentColor }}
        >
          Salvar endereço
        </button>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-2xl border text-base font-semibold"
          style={{
            borderColor: theme.inputBorder,
            color: theme.textPrimary,
          }}
        >
          Voltar
        </button>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const theme = useCheckoutTheme()

  return (
    <div>
      <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none"
        style={{
          borderColor: theme.inputBorder,
          backgroundColor: theme.inputBg,
          color: theme.textPrimary,
        }}
      />
    </div>
  )
}
