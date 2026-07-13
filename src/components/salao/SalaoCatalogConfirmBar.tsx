'use client'

import { Loader2, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCurrency } from '@/lib/utils/format'

export type SalaoStagedCatalogItem = {
  productId: string
  name: string
  unitPrice: number
  quantity: number
  notes: string
  categoryName?: string
  variantIds?: string[]
  extraIds?: string[]
  image?: string | null
}

type Props = {
  staged: SalaoStagedCatalogItem | null
  busy?: boolean
  onQuantityChange: (quantity: number) => void
  onNotesChange: (notes: string) => void
  onConfirm: () => void
  onCancel: () => void
}

export function SalaoCatalogConfirmBar({
  staged,
  busy,
  onQuantityChange,
  onNotesChange,
  onConfirm,
  onCancel,
}: Props) {
  if (!staged) return null

  const lineTotal = staged.unitPrice * staged.quantity

  return (
    <div className="shrink-0 border-t border-blue-200 dark:border-blue-800 bg-blue-50/95 dark:bg-blue-950/50 px-4 py-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-blue-800 dark:text-blue-200 uppercase tracking-wide">
            Confirmar lançamento
          </p>
          <p className="font-bold text-gray-900 dark:text-white truncate">{staged.name}</p>
          {staged.categoryName ? (
            <p className="text-[10px] text-gray-500 dark:text-gray-400">{staged.categoryName}</p>
          ) : null}
        </div>
        <p className="text-lg font-black tabular-nums text-blue-700 dark:text-blue-300 shrink-0">
          {formatCurrency(lineTotal)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0"
            disabled={busy || staged.quantity <= 1}
            onClick={() => onQuantityChange(staged.quantity - 1)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-8 text-center font-bold tabular-nums">{staged.quantity}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0"
            disabled={busy || staged.quantity >= 99}
            onClick={() => onQuantityChange(staged.quantity + 1)}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <Input
          value={staged.notes}
          onChange={(e) => onNotesChange(e.target.value.slice(0, 200))}
          placeholder="Observação (opcional)"
          className="flex-1 min-w-[140px] h-9 text-sm"
          disabled={busy}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          className="bg-blue-600 hover:bg-blue-700 min-w-[140px]"
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
          Confirmar na comanda
        </Button>
      </div>
      <p className="text-[10px] text-gray-500 dark:text-gray-400 hidden sm:block">
        Enter confirma · Esc cancela · Toque no cardápio para trocar o item
      </p>
    </div>
  )
}
