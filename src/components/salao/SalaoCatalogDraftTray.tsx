'use client'

import { useMemo } from 'react'
import { ChevronDown, ChevronUp, Loader2, Minus, Plus, Trash2 } from 'lucide-react'
import { SalaoCatalogProductImage } from '@/components/salao/SalaoCatalogProductImage'
import type { SalaoStagedCatalogItem } from '@/components/salao/SalaoCatalogConfirmBar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'

export type SalaoDraftLine = SalaoStagedCatalogItem & { lineId: string; image?: string | null }

type Props = {
  lines: SalaoDraftLine[]
  expanded: boolean
  onExpandedChange: (open: boolean) => void
  busy?: boolean
  onQuantityChange: (lineId: string, quantity: number) => void
  onRemove: (lineId: string) => void
  onClear: () => void
  onConfirmAll: () => void
}

export function SalaoCatalogDraftTray({
  lines,
  expanded,
  onExpandedChange,
  busy,
  onQuantityChange,
  onRemove,
  onClear,
  onConfirmAll,
}: Props) {
  const total = useMemo(
    () => lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0),
    [lines]
  )
  const itemCount = useMemo(() => lines.reduce((s, l) => s + l.quantity, 0), [lines])

  if (lines.length === 0) return null

  return (
    <div
      className={cn(
        'shrink-0 z-20 border-t border-blue-700/50 bg-gray-950/95 backdrop-blur-md',
        'pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]'
      )}
    >
      {expanded ? (
        <div className="max-h-[min(52vh,420px)] flex flex-col min-h-0 border-b border-gray-700/80">
          <div className="flex items-center justify-between gap-2 px-3 py-2 shrink-0">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-300">
              Rascunho · {itemCount} {itemCount === 1 ? 'item' : 'itens'}
            </p>
            <button
              type="button"
              className="text-xs font-medium text-gray-400 hover:text-white"
              disabled={busy}
              onClick={onClear}
            >
              Limpar
            </button>
          </div>
          <ul className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-2 pb-2 space-y-2">
            {lines.map((line) => (
              <li
                key={line.lineId}
                className="flex gap-2.5 rounded-xl border border-gray-700/80 bg-gray-900/80 p-2"
              >
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-800">
                  <SalaoCatalogProductImage
                    src={line.image}
                    alt={line.name}
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                  <p className="text-sm font-semibold text-white leading-tight line-clamp-2">
                    {line.name}
                  </p>
                  {line.notes.trim() ? (
                    <p className="text-[10px] text-gray-400 line-clamp-1">{line.notes}</p>
                  ) : null}
                  <p className="text-xs font-bold tabular-nums text-blue-300">
                    {formatCurrency(line.unitPrice * line.quantity)}
                  </p>
                </div>
                <div className="flex flex-col items-end justify-between gap-1 shrink-0">
                  <button
                    type="button"
                    className="p-1 text-gray-500 hover:text-red-400"
                    disabled={busy}
                    onClick={() => onRemove(line.lineId)}
                    aria-label="Remover"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <div className="flex items-center gap-0.5 rounded-lg border border-gray-600 bg-gray-950 px-0.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      disabled={busy || line.quantity <= 1}
                      onClick={() => onQuantityChange(line.lineId, line.quantity - 1)}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-6 text-center text-sm font-bold tabular-nums text-white">
                      {line.quantity}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      disabled={busy || line.quantity >= 99}
                      onClick={() => onQuantityChange(line.lineId, line.quantity + 1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <button
        type="button"
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left"
        disabled={busy}
        onClick={() => onExpandedChange(!expanded)}
      >
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-300">
            Rascunho
          </p>
          <p className="text-sm font-semibold text-white">
            {itemCount} {itemCount === 1 ? 'item' : 'itens'} · {formatCurrency(total)}
          </p>
        </div>
        {expanded ? (
          <ChevronDown className="h-5 w-5 shrink-0 text-blue-300" aria-hidden />
        ) : (
          <ChevronUp className="h-5 w-5 shrink-0 text-blue-300" aria-hidden />
        )}
      </button>

      <div className="px-3 pb-2">
        <Button
          type="button"
          className="w-full h-11 bg-blue-600 hover:bg-blue-700 font-bold"
          disabled={busy}
          onClick={onConfirmAll}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Lançar na comanda ({itemCount})
        </Button>
      </div>
    </div>
  )
}
