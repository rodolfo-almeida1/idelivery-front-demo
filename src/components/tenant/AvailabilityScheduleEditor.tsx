'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Plus, Trash2 } from 'lucide-react'

export type AvailabilityScheduleRow = {
  days: number[]
  start: string
  end: string
}

type AvailabilityMode = 'INHERIT' | 'HIDE' | 'UNAVAILABLE'

type Props = {
  enabled: boolean
  mode: AvailabilityMode
  schedule: AvailabilityScheduleRow[]
  onEnabledChange: (enabled: boolean) => void
  onModeChange: (mode: AvailabilityMode) => void
  onScheduleChange: (schedule: AvailabilityScheduleRow[]) => void
  allowInherit?: boolean
  title?: string
  description?: string
}

const DAYS = [
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
  { value: 0, label: 'Dom' },
]

const newRow = (): AvailabilityScheduleRow => ({
  days: [1, 2, 3, 4, 5],
  start: '11:00',
  end: '15:00',
})

export function AvailabilityScheduleEditor({
  enabled,
  mode,
  schedule,
  onEnabledChange,
  onModeChange,
  onScheduleChange,
  allowInherit = false,
  title = 'Disponibilidade programada',
  description = 'Defina dias e horários em que este item aparece no cardápio automaticamente.',
}: Props) {
  const safeSchedule = schedule.length ? schedule : [newRow()]

  const updateRow = (idx: number, patch: Partial<AvailabilityScheduleRow>) => {
    onScheduleChange(safeSchedule.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const toggleDay = (idx: number, day: number) => {
    const row = safeSchedule[idx]
    const days = row.days.includes(day) ? row.days.filter((d) => d !== day) : [...row.days, day].sort()
    updateRow(idx, { days })
  }

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-blue-950 dark:text-blue-100">{title}</p>
          <p className="mt-1 text-xs text-blue-900/80 dark:text-blue-200/80">{description}</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-blue-950 dark:text-blue-100">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onEnabledChange(e.target.checked)}
            className="rounded border-blue-300 dark:accent-blue-500"
          />
          Ativar
        </label>
      </div>

      {enabled ? (
        <div className="mt-4 space-y-4">
          <div>
            <Label className="text-xs text-blue-950 dark:text-blue-100">Fora do horário</Label>
            <select
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm dark:bg-gray-800 dark:text-white"
              value={mode}
              onChange={(e) => onModeChange(e.target.value as AvailabilityMode)}
            >
              {allowInherit ? <option value="INHERIT">Seguir categoria</option> : null}
              <option value="HIDE">Ocultar do cardápio</option>
              <option value="UNAVAILABLE">Mostrar como indisponível</option>
            </select>
          </div>

          {safeSchedule.map((row, idx) => (
            <div key={idx} className="rounded-lg border border-blue-100 bg-white p-3 dark:border-blue-900/40 dark:bg-gray-900">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Faixa {idx + 1}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-red-500"
                  onClick={() => onScheduleChange(safeSchedule.filter((_, i) => i !== idx))}
                  disabled={safeSchedule.length <= 1}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="mb-3 flex flex-wrap gap-2">
                {DAYS.map((day) => (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(idx, day.value)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                      row.days.includes(day.value)
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300'
                    }`}
                  >
                    {day.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Início</Label>
                  <Input type="time" value={row.start} onChange={(e) => updateRow(idx, { start: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">Fim</Label>
                  <Input type="time" value={row.end} onChange={(e) => updateRow(idx, { end: e.target.value })} />
                </div>
              </div>
            </div>
          ))}

          <Button type="button" variant="outline" size="sm" onClick={() => onScheduleChange([...safeSchedule, newRow()])}>
            <Plus className="mr-2 h-4 w-4" />
            Adicionar faixa
          </Button>
        </div>
      ) : null}
    </div>
  )
}
