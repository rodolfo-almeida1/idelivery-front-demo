'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { AvailabilityScheduleRow } from '@/components/tenant/AvailabilityScheduleEditor'
import { cn } from '@/lib/utils'
import { Clock, Plus, Trash2, X } from 'lucide-react'

const DAYS = [
  { value: 0, label: 'DOM' },
  { value: 1, label: 'SEG' },
  { value: 2, label: 'TER' },
  { value: 3, label: 'QUA' },
  { value: 4, label: 'QUI' },
  { value: 5, label: 'SEX' },
  { value: 6, label: 'SÁB' },
]

const itemFieldClass = cn(
  'border-gray-300 !bg-white text-gray-900',
  'dark:border-gray-600 dark:!bg-gray-800 dark:text-white'
)

type Props = {
  open: boolean
  onClose: () => void
  /** Uma entrada por intervalo (mesmos dias, horários diferentes viram várias linhas). */
  onSave: (rows: AvailabilityScheduleRow[]) => void
  initialRow?: AvailabilityScheduleRow | null
}

type IntervalSlot = { id: string; start: string; end: string }

function newIntervalId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `iv-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function defaultIntervals(): IntervalSlot[] {
  return [{ id: newIntervalId(), start: '00:00', end: '23:59' }]
}

function isValidInterval(iv: IntervalSlot): boolean {
  return Boolean(iv.start) && Boolean(iv.end) && iv.start !== iv.end
}

function rowsFromModalState(days: number[], intervals: IntervalSlot[]): AvailabilityScheduleRow[] {
  const sortedDays = [...days].sort((a, b) => a - b)
  return intervals.map((iv) => ({ days: sortedDays, start: iv.start, end: iv.end }))
}

export function MenuEditorAvailabilityPeriodModal({
  open,
  onClose,
  onSave,
  initialRow,
}: Props) {
  const [days, setDays] = useState<number[]>([])
  const [intervals, setIntervals] = useState<IntervalSlot[]>(defaultIntervals)

  useEffect(() => {
    if (!open) return
    if (initialRow) {
      setDays([...initialRow.days])
      setIntervals([
        { id: newIntervalId(), start: initialRow.start, end: initialRow.end },
      ])
    } else {
      setDays([])
      setIntervals(defaultIntervals())
    }
  }, [open, initialRow])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const toggleDay = (day: number) => {
    setDays((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day)
      return [...prev, day].sort((a, b) => a - b)
    })
  }

  const updateInterval = (id: string, patch: Partial<Pick<IntervalSlot, 'start' | 'end'>>) => {
    setIntervals((prev) => prev.map((iv) => (iv.id === id ? { ...iv, ...patch } : iv)))
  }

  const addInterval = () => {
    setIntervals((prev) => {
      if (prev.length >= 8) return prev
      return [...prev, { id: newIntervalId(), start: '00:00', end: '12:00' }]
    })
  }

  const removeInterval = (id: string) => {
    setIntervals((prev) => (prev.length <= 1 ? prev : prev.filter((iv) => iv.id !== id)))
  }

  if (!open) return null

  const canSave =
    days.length > 0 && intervals.length > 0 && intervals.every(isValidInterval)

  return (
    <div
      className="menu-editor-modal-backdrop fixed inset-0 z-[110] flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="availability-period-title"
        className="menu-editor-modal-panel flex max-h-[min(92vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl sm:rounded-2xl dark:border-gray-700 dark:bg-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <h2 id="availability-period-title" className="text-lg font-bold text-gray-900 dark:text-white">
            {initialRow ? 'Editar período de disponibilidade' : 'Adicionar período de disponibilidade'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div>
            <Label className="text-sm font-medium text-gray-800 dark:text-gray-200">
              Selecione os dias em que o produto estará disponível
            </Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {DAYS.map((day) => {
                const selected = days.includes(day.value)
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={cn(
                      'min-w-[3rem] rounded-lg border px-3 py-2 text-xs font-bold transition-colors',
                      selected
                        ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300'
                    )}
                  >
                    {day.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <Label className="text-sm font-medium text-gray-800 dark:text-gray-200">
                Horários nestes dias (vários intervalos, ex.: manhã e noite)
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addInterval}
                disabled={intervals.length >= 8}
                className="h-8 gap-1 border-blue-500 text-blue-700 hover:bg-blue-50 dark:border-blue-500 dark:text-blue-300 dark:hover:bg-blue-950/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar horário
              </Button>
            </div>
            <ul className="mt-3 space-y-4">
              {intervals.map((iv, idx) => (
                <li
                  key={iv.id}
                  className="rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-900/50"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                      Intervalo {idx + 1}
                    </span>
                    {intervals.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeInterval(iv.id)}
                        className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                        aria-label={`Remover intervalo ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor={`avail-start-${iv.id}`} className="text-xs text-gray-500">
                        De
                      </Label>
                      <div className="relative mt-1">
                        <Input
                          id={`avail-start-${iv.id}`}
                          type="time"
                          value={iv.start}
                          onChange={(e) => updateInterval(iv.id, { start: e.target.value })}
                          className={cn('pr-9', itemFieldClass)}
                        />
                        <Clock className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor={`avail-end-${iv.id}`} className="text-xs text-gray-500">
                        Até
                      </Label>
                      <div className="relative mt-1">
                        <Input
                          id={`avail-end-${iv.id}`}
                          type="time"
                          value={iv.end}
                          onChange={(e) => updateInterval(iv.id, { end: e.target.value })}
                          className={cn('pr-9', itemFieldClass)}
                        />
                        <Clock className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
            <span className="font-semibold">Importante:</span> o produto fica visível nos dias
            marcados apenas dentro dos intervalos configurados (a união de todos). Se nenhum
            período for salvo no produto, ele permanece sempre visível (sem agenda).
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-100 px-5 py-4 dark:border-gray-700">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!canSave}
            onClick={() => {
              if (!canSave) return
              onSave(rowsFromModalState(days, intervals))
              onClose()
            }}
            className="bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            Salvar
          </Button>
        </div>
      </div>
    </div>
  )
}

function formatPeriodSummary(row: AvailabilityScheduleRow): string {
  const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  const days = [...row.days]
    .sort((a, b) => a - b)
    .map((d) => labels[d] ?? '')
    .filter(Boolean)
    .join(', ')
  return `${days} · ${row.start} – ${row.end}`
}

export { formatPeriodSummary }
