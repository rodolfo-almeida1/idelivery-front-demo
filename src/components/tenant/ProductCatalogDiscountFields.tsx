'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  salePriceFromFixedList,
  salePriceFromList,
  type CatalogDiscountType,
} from '@/lib/menu/product-catalog-discount'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import { useMemo } from 'react'

type Props = {
  discountEnabled: boolean
  onDiscountEnabledChange: (enabled: boolean) => void
  discountType: CatalogDiscountType
  onDiscountTypeChange: (type: CatalogDiscountType) => void
  discountPercent: string
  onDiscountPercentChange: (value: string) => void
  discountFixedAmount: string
  onDiscountFixedAmountChange: (value: string) => void
  listPrice: number
  fieldClass?: string
}

export function ProductCatalogDiscountFields({
  discountEnabled,
  onDiscountEnabledChange,
  discountType,
  onDiscountTypeChange,
  discountPercent,
  onDiscountPercentChange,
  discountFixedAmount,
  onDiscountFixedAmountChange,
  listPrice,
  fieldClass,
}: Props) {
  const discountedPreview = useMemo(() => {
    if (!discountEnabled || listPrice <= 0) return null
    if (discountType === 'FIXED') {
      const fixed = parseFloat(discountFixedAmount.replace(',', '.')) || 0
      if (fixed <= 0 || fixed >= listPrice) return null
      return salePriceFromFixedList(listPrice, fixed)
    }
    const pct = Math.min(99, Math.max(0, parseFloat(discountPercent.replace(',', '.')) || 0))
    if (pct <= 0) return null
    return salePriceFromList(listPrice, pct)
  }, [discountEnabled, discountType, discountPercent, discountFixedAmount, listPrice])

  const inputClass = cn(
    fieldClass,
    'border-gray-300 bg-white text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white'
  )

  return (
    <div className="space-y-3 sm:col-span-2">
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
          Adicionar desconto
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={discountEnabled}
          onClick={() => {
            const next = !discountEnabled
            onDiscountEnabledChange(next)
            if (next) {
              if (discountType === 'PERCENTAGE' && !discountPercent.trim()) {
                onDiscountPercentChange('10')
              }
              if (discountType === 'FIXED' && !discountFixedAmount.trim()) {
                onDiscountFixedAmountChange('5,00')
              }
            }
          }}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full transition-colors',
            discountEnabled ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
              discountEnabled ? 'translate-x-5' : ''
            )}
          />
        </button>
      </div>

      {discountEnabled ? (
        <div className="max-w-md space-y-3">
          <div>
            <Label className="text-xs text-gray-500 dark:text-gray-400">Tipo de desconto</Label>
            <div className="mt-1.5 flex gap-2">
              <button
                type="button"
                onClick={() => onDiscountTypeChange('PERCENTAGE')}
                className={cn(
                  'flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  discountType === 'PERCENTAGE'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/25 dark:text-blue-300'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-600 dark:text-gray-400'
                )}
              >
                Porcentagem (%)
              </button>
              <button
                type="button"
                onClick={() => onDiscountTypeChange('FIXED')}
                className={cn(
                  'flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                  discountType === 'FIXED'
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/25 dark:text-blue-300'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-600 dark:text-gray-400'
                )}
              >
                Valor fixo (R$)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {discountType === 'PERCENTAGE' ? (
              <div>
                <Label htmlFor="product-discount-pct">Desconto</Label>
                <div className={cn('mt-1 flex h-10 items-center rounded-md border px-3', inputClass)}>
                  <Input
                    id="product-discount-pct"
                    value={discountPercent}
                    onChange={(e) => onDiscountPercentChange(e.target.value.replace(/[^\d.,]/g, ''))}
                    inputMode="decimal"
                    placeholder="0"
                    className="h-8 flex-1 border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
                  />
                  <span className="shrink-0 text-sm text-gray-500 dark:text-gray-400">%</span>
                </div>
              </div>
            ) : (
              <div>
                <Label htmlFor="product-discount-fixed">Desconto em R$</Label>
                <div className={cn('mt-1 flex h-10 items-center rounded-md border px-3', inputClass)}>
                  <span className="shrink-0 text-sm text-gray-500 dark:text-gray-400">R$</span>
                  <Input
                    id="product-discount-fixed"
                    value={discountFixedAmount}
                    onChange={(e) => onDiscountFixedAmountChange(e.target.value.replace(/[^\d.,]/g, ''))}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="h-8 flex-1 border-0 bg-transparent p-0 pl-1 shadow-none focus-visible:ring-0"
                  />
                </div>
              </div>
            )}
            <div>
              <Label htmlFor="product-discount-price">Preço com desconto</Label>
              <div
                className={cn(
                  'mt-1 flex h-10 items-center rounded-md border px-3',
                  inputClass,
                  'bg-gray-50 dark:bg-gray-900/40'
                )}
              >
                <span
                  id="product-discount-price"
                  className="text-sm font-medium tabular-nums text-gray-900 dark:text-white"
                >
                  {discountedPreview != null ? formatCurrency(discountedPreview) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
