'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { useCheckoutTheme } from './CheckoutThemeContext'

type Props = {
  open: boolean
  onClose: () => void
  total: number
  changeFor: string
  onChangeForChange: (v: string) => void
  needsChange: boolean
  onNeedsChangeChange: (v: boolean) => void
  onContinue: () => void
}

const QUICK_AMOUNTS = [10, 20, 50, 100]

export function CheckoutChangeModal({
  open,
  onClose,
  total,
  changeFor,
  onChangeForChange,
  needsChange,
  onNeedsChangeChange,
  onContinue,
}: Props) {
  const theme = useCheckoutTheme()
  const [localValue, setLocalValue] = useState(changeFor)

  if (!open) return null

  const numericChange = Math.max(0, Number(localValue.replace(',', '.') || 0))
  const changeValid = !needsChange || numericChange >= total

  const applyQuick = (amount: number) => {
    const next = Math.ceil((total + amount) * 100) / 100
    setLocalValue(String(next.toFixed(2)))
    onNeedsChangeChange(true)
  }

  const handleContinue = () => {
    onChangeForChange(localValue)
    onNeedsChangeChange(needsChange)
    if (needsChange && numericChange < total) return
    onContinue()
  }

  const inputStyle = {
    borderColor: theme.inputBorder,
    backgroundColor: theme.inputBg,
    color: theme.textPrimary,
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Fechar" />
      <div
        className="relative z-10 w-full max-w-md rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl"
        style={{ backgroundColor: theme.cardBg }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold" style={{ color: theme.textPrimary }}>
            Precisa de troco?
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
          className="mb-4 flex items-center justify-between rounded-2xl border px-4 py-3"
          style={{ borderColor: theme.cardBorder }}
        >
          <span className="text-sm" style={{ color: theme.textSecondary }}>
            Total do pedido
          </span>
          <span className="text-lg font-bold" style={{ color: theme.textPrimary }}>
            {formatCurrency(total)}
          </span>
        </div>

        <p className="mb-4 text-xs" style={{ color: theme.textMuted }}>
          Informe o valor em dinheiro que você vai pagar para que o entregador leve o troco.
        </p>

        <div className="mb-4 grid grid-cols-2 gap-2">
          {QUICK_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => applyQuick(amt)}
              className="rounded-xl border py-2.5 text-sm font-semibold"
              style={{
                borderColor: theme.inputBorder,
                color: theme.textPrimary,
                backgroundColor: theme.surfaceMuted,
              }}
            >
              +{formatCurrency(amt)}
            </button>
          ))}
        </div>

        <div className="mb-4">
          <label className="mb-1 block text-xs font-medium" style={{ color: theme.textMuted }}>
            Ou digite outro valor
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={localValue ? `R$ ${localValue}` : ''}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d.,]/g, '').replace(',', '.')
              setLocalValue(raw)
              onNeedsChangeChange(true)
            }}
            placeholder="R$ 0,00"
            className="w-full rounded-xl border px-4 py-2.5 text-sm outline-none"
            style={inputStyle}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setLocalValue('')
            onNeedsChangeChange(false)
          }}
          className="mb-4 w-full rounded-xl border py-3 text-sm font-semibold"
          style={{
            borderColor: theme.inputBorder,
            color: theme.textPrimary,
          }}
        >
          Não preciso de troco
        </button>

        {!changeValid && needsChange && (
          <p className="mb-2 text-xs text-red-500">
            O valor deve ser igual ou maior que {formatCurrency(total)}.
          </p>
        )}

        <button
          type="button"
          disabled={needsChange && numericChange < total}
          onClick={handleContinue}
          className="flex min-h-[48px] w-full items-center justify-center rounded-2xl text-base font-bold text-white disabled:opacity-45"
          style={{ backgroundColor: theme.accentColor }}
        >
          Continuar
        </button>
      </div>
    </div>
  )
}
