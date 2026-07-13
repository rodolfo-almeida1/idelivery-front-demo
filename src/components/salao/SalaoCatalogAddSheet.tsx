'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCurrency } from '@/lib/utils/format'
import type { SalaoCatalogProduct } from '@/lib/presencial/types'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import {
  waiterNativeOverlayClass,
  waiterNativePanelClass,
} from '@/lib/presencial/waiter-native-chrome'
import { cn } from '@/lib/utils'

type Props = {
  product: SalaoCatalogProduct
  categoryName?: string
  busy?: boolean
  onClose: () => void
  onConfirm: (quantity: number, notes: string | null) => void | Promise<void>
}

export function SalaoCatalogAddSheet({
  product,
  categoryName,
  busy,
  onClose,
  onConfirm,
}: Props) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)
  const [qty, setQty] = useState(1)
  const [notes, setNotes] = useState('')

  useEffect(() => {
    setQty(1)
    setNotes('')
  }, [product.id])

  const bump = (delta: number) => {
    setQty((q) => Math.min(99, Math.max(1, q + delta)))
  }

  return (
    <div
      className={
        native
          ? waiterNativeOverlayClass('z-[70]')
          : 'fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center max-w-[100vw] overflow-hidden'
      }
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div
        className={cn(
          native
            ? waiterNativePanelClass('max-w-md p-4 space-y-4')
            : 'w-full max-w-md rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl p-4 space-y-4 min-w-0'
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {categoryName ? (
              <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                {categoryName}
              </p>
            ) : null}
            <h4 className="font-bold text-gray-900 dark:text-white leading-snug">{product.name}</h4>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-300 mt-0.5">
              {formatCurrency(product.price)}
              {qty > 1 ? (
                <span className="text-gray-500 dark:text-gray-400 font-normal">
                  {' '}
                  · {formatCurrency(product.price * qty)}
                </span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            className="p-1 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div>
          <p className="text-xs font-medium text-gray-600 dark:text-gray-400 mb-2">Quantidade</p>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-10 w-10"
              disabled={busy || qty <= 1}
              onClick={() => bump(-1)}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="text-xl font-bold tabular-nums w-10 text-center">{qty}</span>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-10 w-10"
              disabled={busy || qty >= 99}
              onClick={() => bump(1)}
            >
              <Plus className="h-4 w-4" />
            </Button>
            <div className="flex gap-1.5 ml-auto">
              {[2, 3].map((n) => (
                <Button
                  key={n}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setQty(n)}
                >
                  {n}x
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-gray-600 dark:text-gray-400 block mb-1.5">
            Observação (opcional)
          </label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: sem cebola"
            maxLength={300}
            disabled={busy}
            className="rounded-xl"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busy) {
                e.preventDefault()
                void onConfirm(qty, notes.trim() || null)
              }
            }}
          />
        </div>

        <Button
          type="button"
          className="w-full bg-blue-600 hover:bg-blue-700"
          disabled={busy}
          onClick={() => void onConfirm(qty, notes.trim() || null)}
        >
          Adicionar {qty > 1 ? `${qty} itens` : 'item'}
        </Button>
        <p className="text-[10px] text-center text-gray-400">Enter confirma · Esc fecha</p>
      </div>
    </div>
  )
}
