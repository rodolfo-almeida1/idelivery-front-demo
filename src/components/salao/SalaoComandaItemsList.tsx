'use client'

import { Minus, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/utils/format'
import {
  groupComandaItemsByKitchenRound,
  kitchenStatusBadgeClass,
  kitchenStatusLabel,
} from '@/lib/presencial/comanda-kitchen-ui'
import type { SalaoComandaItem } from '@/lib/presencial/types'
import { cn } from '@/lib/utils'

type Props = {
  items: SalaoComandaItem[]
  isOpen: boolean
  itemBusy: boolean
  onUpdateQty: (itemId: string, qty: number) => void
  onRemove: (itemId: string) => void
}

export function SalaoComandaItemsList({
  items,
  isOpen,
  itemBusy,
  onUpdateQty,
  onRemove,
}: Props) {
  const groups = groupComandaItemsByKitchenRound(items)

  if (items.length === 0) {
    return <p className="text-sm text-gray-500">Nenhum item lançado.</p>
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.key}>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
            {group.title}
          </p>
          <ul className="space-y-2">
            {group.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2 text-sm border-b border-gray-100 dark:border-gray-700/80 pb-2 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {item.quantity}x {item.product?.name ?? 'Item'}
                    </span>
                    <span
                      className={cn(
                        'text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded',
                        kitchenStatusBadgeClass(item.kitchenStatus)
                      )}
                    >
                      {kitchenStatusLabel(item.kitchenStatus, {
                        prepStationSlug: item.prepStationSlug,
                        prepStationName: item.prepStationName,
                        prepDestination: item.prepDestination,
                      })}
                    </span>
                  </div>
                  {item.notes ? (
                    <p className="text-xs text-gray-500 mt-0.5">Obs.: {item.notes}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isOpen && (item.kitchenStatus ?? 'DRAFT') === 'DRAFT' && (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        disabled={itemBusy}
                        onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        disabled={itemBusy}
                        onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-600"
                        disabled={itemBusy}
                        onClick={() => onRemove(item.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                  <span className="w-16 text-right font-medium tabular-nums">
                    {formatCurrency(item.totalPrice)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
