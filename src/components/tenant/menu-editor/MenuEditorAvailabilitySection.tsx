'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { AvailabilityScheduleRow } from '@/components/tenant/AvailabilityScheduleEditor'
import {
  MenuEditorAvailabilityPeriodModal,
  formatPeriodSummary,
} from '@/components/tenant/menu-editor/MenuEditorAvailabilityPeriodModal'
import { cn } from '@/lib/utils'
import { Loader2, Plus, Trash2 } from 'lucide-react'

const itemFieldClass = cn(
  'border-gray-300 !bg-white text-gray-900',
  'dark:border-gray-600 dark:!bg-gray-800 dark:text-white'
)

type Props = {
  schedule: AvailabilityScheduleRow[]
  mode: 'HIDE' | 'UNAVAILABLE'
  onScheduleChange: (schedule: AvailabilityScheduleRow[]) => void
  onModeChange: (mode: 'HIDE' | 'UNAVAILABLE') => void
  /** Ex.: "categoria" ou "produto" — textos de ajuda */
  entityLabel?: string
  saving?: boolean
  className?: string
}

export function MenuEditorAvailabilitySection({
  schedule,
  mode,
  onScheduleChange,
  onModeChange,
  entityLabel = 'item',
  saving = false,
  className,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)

  return (
    <section className={cn('rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900/40', className)}>
      <MenuEditorAvailabilityPeriodModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingIndex(null)
        }}
        initialRow={editingIndex != null ? schedule[editingIndex] : null}
        onSave={(rows) => {
          onScheduleChange(
            editingIndex != null
              ? schedule.flatMap((row, i) => (i === editingIndex ? rows : [row]))
              : [...schedule, ...rows]
          )
          setEditingIndex(null)
        }}
      />

      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Disponibilidade</h3>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        Programe quando esta {entityLabel} aparece no cardápio. Vários horários no mesmo período ou
        mais de um bloco com &quot;Adicionar período&quot;. Produtos sem agenda própria seguem a
        da categoria.
      </p>

      <Button
        type="button"
        variant="outline"
        disabled={saving}
        onClick={() => {
          setEditingIndex(null)
          setModalOpen(true)
        }}
        className="mt-3 h-10 w-full max-w-md border-blue-500 text-blue-600 hover:bg-blue-50 dark:border-blue-500 dark:text-blue-400"
      >
        {saving ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <Plus className="mr-1.5 h-4 w-4" />
        )}
        Adicionar período
      </Button>

      {schedule.length === 0 ? (
        <p className="mt-3 text-center text-sm text-gray-400">
          Nenhum período — a {entityLabel} fica sempre visível no cardápio
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {schedule.map((row, idx) => (
            <li
              key={`${idx}-${row.days.join('-')}-${row.start}-${row.end}`}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50/80 px-3 py-2 dark:border-gray-600 dark:bg-gray-900/40"
            >
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditingIndex(idx)
                  setModalOpen(true)
                }}
                className="min-w-0 flex-1 text-left text-sm font-medium text-gray-900 hover:text-blue-600 disabled:opacity-50 dark:text-white dark:hover:text-blue-400"
              >
                {formatPeriodSummary(row)}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => onScheduleChange(schedule.filter((_, i) => i !== idx))}
                className="ml-2 shrink-0 text-red-400 hover:text-red-600 disabled:opacity-50"
                aria-label="Remover período"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {schedule.length > 0 ? (
        <div className="mt-4 max-w-md">
          <Label htmlFor="category-availability-mode">Fora do horário</Label>
          <select
            id="category-availability-mode"
            value={mode}
            disabled={saving}
            onChange={(e) => onModeChange(e.target.value as 'HIDE' | 'UNAVAILABLE')}
            className={cn('mt-1 h-10 w-full rounded-md border px-3 text-sm', itemFieldClass)}
          >
            <option value="HIDE">Ocultar do cardápio</option>
            <option value="UNAVAILABLE">Mostrar como indisponível</option>
          </select>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Define o que acontece quando a {entityLabel} está fora dos períodos cadastrados.
          </p>
        </div>
      ) : null}
    </section>
  )
}
