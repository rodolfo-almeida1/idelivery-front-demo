'use client'

import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DISPATCH_INTERVAL_OPTIONS,
  type DispatchMessageIntervalSeconds,
} from '@/lib/marketing/disparos-safety'

type Props = {
  value: DispatchMessageIntervalSeconds
  onChange: (seconds: DispatchMessageIntervalSeconds) => void
  disabled?: boolean
}

export function DispatchIntervalSelector({ value, onChange, disabled }: Props) {
  return (
    <div className="rounded-xl border border-gray-200 p-5 dark:border-gray-700 dark:bg-gray-900/30">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-gray-900 dark:text-white">Intervalo entre envios</p>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Pausa entre cada número no mesmo disparo. Valores maiores reduzem o risco de restrição no
              WhatsApp.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DISPATCH_INTERVAL_OPTIONS.map((sec) => {
                const active = value === sec
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(sec)}
                    className={cn(
                      'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-gray-300 bg-white text-gray-700 hover:border-emerald-400 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200',
                      disabled && 'cursor-not-allowed opacity-60'
                    )}
                  >
                    {sec}s
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
