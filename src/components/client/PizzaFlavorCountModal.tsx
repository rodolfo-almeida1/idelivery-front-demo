'use client'

import { Pizza } from 'lucide-react'
import { PizzaFractionPreview } from '@/components/client/PizzaFractionPreview'
import { cn } from '@/lib/utils'

type Props = {
  open: boolean
  categoryName: string
  sizeName: string
  maxSlots: number
  merchantMaxSlots?: number | null
  primaryColor: string
  isDark: boolean
  cardBg: string
  textPrimary: string
  textSecondary: string
  borderColor: string
  onClose: () => void
  onSelect: (slotCount: 1 | 2 | 3) => void
}

const OPTION_META: Record<1 | 2 | 3, { label: string; hint: string }> = {
  1: { label: '1 sabor', hint: 'Sabor inteiro' },
  2: { label: '2 sabores', hint: 'Meio a meio' },
  3: { label: '3 sabores', hint: 'Três partes' },
}

export function PizzaFlavorCountModal({
  open,
  categoryName,
  sizeName,
  maxSlots,
  merchantMaxSlots,
  primaryColor,
  isDark,
  cardBg,
  textPrimary,
  textSecondary,
  borderColor,
  onClose,
  onSelect,
}: Props) {
  if (!open || maxSlots < 2) return null

  const merchantCap = Math.min(3, Math.max(1, Number(merchantMaxSlots ?? maxSlots)))
  const capped = Math.min(maxSlots, merchantCap)

  const options = ([1, 2, 3] as const)
    .filter((count) => count <= capped)
    .map((count) => ({ count, ...OPTION_META[count] }))

  const emptySlice = isDark ? '#374151' : '#f3f4f6'
  const crust = isDark ? '#6b7280' : '#d1d5db'
  const filledSlice = `${primaryColor}40`

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-t-3xl p-6 shadow-2xl sm:rounded-2xl"
        style={{ backgroundColor: cardBg, color: textPrimary }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight" style={{ color: textPrimary }}>
              Escolha o número de sabores
            </h2>
            <p className="mt-1 text-sm" style={{ color: textSecondary }}>
              {categoryName}
              {sizeName ? ` · ${sizeName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none transition-opacity hover:opacity-70"
            style={{ color: textSecondary, backgroundColor: isDark ? '#374151' : '#f3f4f6' }}
            aria-label="Fechar"
          >
            ×
          </button>
        </div>

        <div
          className={cn(
            'mt-6 grid gap-3',
            options.length === 1 ? 'grid-cols-1' : options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          )}
        >
          {options.map(({ count, label, hint }) => (
            <button
              key={count}
              type="button"
              onClick={() => onSelect(count)}
              className="group flex flex-col items-center gap-2.5 rounded-2xl border px-3 py-5 text-center transition-all active:scale-[0.98]"
              style={{
                borderColor,
                backgroundColor: isDark ? '#111827' : '#fafafa',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = primaryColor
                e.currentTarget.style.backgroundColor = `${primaryColor}0c`
                e.currentTarget.style.boxShadow = `0 8px 24px ${primaryColor}18`
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = borderColor
                e.currentTarget.style.backgroundColor = isDark ? '#111827' : '#fafafa'
                e.currentTarget.style.boxShadow = 'none'
              }}
            >
              <div
                className="flex h-[88px] w-[88px] items-center justify-center rounded-full transition-colors"
                style={{
                  backgroundColor: isDark ? '#0f172a' : '#fff',
                  border: `2px solid ${borderColor}`,
                }}
              >
                {count === 1 ? (
                  <Pizza className="h-9 w-9 opacity-80" style={{ color: primaryColor }} strokeWidth={1.5} />
                ) : (
                  <PizzaFractionPreview
                    slots={count === 3 ? 3 : 2}
                    filled={count}
                    filledColor={filledSlice}
                    emptyColor={emptySlice}
                    crustColor={crust}
                    size={72}
                    showLabel={false}
                  />
                )}
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: textPrimary }}>
                  {label}
                </p>
                <p className="mt-0.5 text-xs" style={{ color: textSecondary }}>
                  {hint}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}