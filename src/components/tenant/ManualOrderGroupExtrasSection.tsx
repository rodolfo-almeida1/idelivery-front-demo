'use client'

import { Minus, Plus } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import {
  countSelectedUnitsInGroup,
  getGroupSelectionMaxCap,
} from '@/lib/menu/complement-pricing'
import type { ManualOrderGroupConfig } from '@/lib/menu/manual-order-item-pricing'
import {
  adjustQuantityInGroup,
  formatOptionGroupSelectionHint,
  isSingleChoiceGroup,
  toggleSelectedExtrasInGroup,
} from '@/lib/menu/option-group-selection'

type ExtraRow = {
  id: string
  name: string
  price: number
  isOutOfStock?: boolean
}

type Props = {
  group: ManualOrderGroupConfig
  extras: ExtraRow[]
  selectedExtras: Record<string, number>
  onSelectedExtrasChange: (next: Record<string, number>) => void
}

export function ManualOrderGroupExtrasSection({
  group,
  extras,
  selectedExtras,
  onSelectedExtrasChange,
}: Props) {
  const groupItemIds = extras.map((e) => e.id)
  const singleChoice = isSingleChoiceGroup(group)
  const selectionMaxCap = getGroupSelectionMaxCap(group)
  const selectedInGroupCount = countSelectedUnitsInGroup(group.selectionType, groupItemIds, (id) =>
    group.selectionType === 'QUANTITY'
      ? Math.max(0, selectedExtras[id] || 0)
      : (selectedExtras[id] || 0) > 0
        ? 1
        : 0
  )
  const reachedGroupHardLimit =
    !singleChoice && selectionMaxCap != null && selectedInGroupCount >= selectionMaxCap
  const quantityPlusDisabled =
    group.selectionType === 'QUANTITY' && reachedGroupHardLimit

  return (
    <div className="mb-4">
      <h4 className="mb-2 font-semibold dark:text-white">{group.name}</h4>
      <p className="mb-2 text-xs text-gray-500 dark:text-gray-400">
        {formatOptionGroupSelectionHint(group)}
      </p>
      <div className="space-y-2">
        {extras.map((extra) => {
          const qty = Math.max(0, selectedExtras[extra.id] || 0)
          const checked = qty > 0
          const checkboxRowAtMax =
            group.selectionType !== 'QUANTITY' && reachedGroupHardLimit && !checked

          if (group.selectionType === 'QUANTITY') {
            return (
              <div
                key={extra.id}
                className="flex items-center gap-2 rounded border p-2 dark:border-gray-600"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded border text-sm font-bold dark:border-gray-600"
                    disabled={qty <= 0 || !!extra.isOutOfStock}
                    onClick={() =>
                      onSelectedExtrasChange(
                        adjustQuantityInGroup(selectedExtras, group, groupItemIds, extra.id, -1)
                      )
                    }
                    aria-label={`Menos ${extra.name}`}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[18px] text-center text-xs tabular-nums dark:text-gray-300">
                    {qty}
                  </span>
                  <button
                    type="button"
                    className="flex h-7 w-7 items-center justify-center rounded border text-sm font-bold disabled:opacity-40 dark:border-gray-600"
                    disabled={quantityPlusDisabled || !!extra.isOutOfStock}
                    onClick={() =>
                      onSelectedExtrasChange(
                        adjustQuantityInGroup(selectedExtras, group, groupItemIds, extra.id, 1)
                      )
                    }
                    aria-label={`Mais ${extra.name}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="flex-1 text-sm dark:text-gray-300">
                  {extra.name}
                  {extra.isOutOfStock && (
                    <span className="ml-2 text-xs font-semibold text-red-500">Em falta</span>
                  )}
                </span>
                {extra.price > 0 && (
                  <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>
                )}
              </div>
            )
          }

          return (
            <label
              key={extra.id}
              className={`flex items-center gap-2 rounded border p-2 dark:border-gray-600 ${
                checkboxRowAtMax || extra.isOutOfStock
                  ? 'cursor-not-allowed opacity-50'
                  : 'cursor-pointer'
              }`}
            >
              <input
                type={singleChoice ? 'radio' : 'checkbox'}
                name={`manual-order-group-${group.key}`}
                checked={checked}
                disabled={checkboxRowAtMax || !!extra.isOutOfStock}
                onChange={(e) => {
                  if (singleChoice && !e.target.checked) return
                  onSelectedExtrasChange(
                    toggleSelectedExtrasInGroup(
                      selectedExtras,
                      group,
                      groupItemIds,
                      extra.id,
                      e.target.checked
                    )
                  )
                }}
              />
              <span className="flex-1 text-sm dark:text-gray-300">
                {extra.name}
                {extra.isOutOfStock && (
                  <span className="ml-2 text-xs font-semibold text-red-500">Em falta</span>
                )}
              </span>
              {extra.price > 0 && (
                <span className="text-xs dark:text-gray-300">+{formatCurrency(extra.price)}</span>
              )}
            </label>
          )
        })}
      </div>
    </div>
  )
}
