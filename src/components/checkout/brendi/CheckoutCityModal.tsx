'use client'

import { X } from 'lucide-react'
import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  open: boolean
  onClose: () => void
  cities: Array<{ city: string; state?: string; label: string }>
  onSelect: (city: string, state?: string) => void
}

export function CheckoutCityModal({ open, onClose, cities, onSelect }: Props) {
  const theme = useCheckoutTheme()

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Fechar" />
      <div
        className="relative z-10 w-full max-w-md rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl"
        style={{ backgroundColor: theme.cardBg }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold" style={{ color: theme.textPrimary }}>
            Escolha a cidade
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
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {cities.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => {
                onSelect(c.city, c.state)
                onClose()
              }}
              className="flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-medium"
              style={{
                borderColor: theme.cardBorder,
                color: theme.textPrimary,
                backgroundColor: theme.cardBg,
              }}
            >
              <span style={{ color: theme.accentColor }}>📍</span>
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
