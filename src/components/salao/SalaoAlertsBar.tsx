'use client'

import { AlertTriangle, BellRing, CalendarClock, ChefHat, Clock } from 'lucide-react'
import type { SalaoAlert } from '@/lib/presencial/salao-alerts'
import { cn } from '@/lib/utils'

const ICON: Record<SalaoAlert['kind'], typeof AlertTriangle> = {
  empty_comanda: Clock,
  kitchen_ready: ChefHat,
  qr_pending: BellRing,
  bill_requested: AlertTriangle,
  reservation_soon: CalendarClock,
}

type Props = {
  alerts: SalaoAlert[]
  onSelect: (alert: SalaoAlert) => void
}

export function SalaoAlertsBar({ alerts, onSelect }: Props) {
  if (alerts.length === 0) return null

  return (
    <div
      className="rounded-xl border border-amber-200/90 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/30 p-2.5"
      role="region"
      aria-label="Alertas do salão"
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200 px-1 mb-2">
        Atenção no salão
      </p>
      <div className="flex flex-wrap gap-2">
        {alerts.slice(0, 8).map((alert) => {
          const Icon = ICON[alert.kind]
          return (
            <button
              key={alert.id}
              type="button"
              onClick={() => onSelect(alert)}
              className={cn(
                'inline-flex items-center gap-1.5 max-w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-colors',
                alert.severity === 'warning'
                  ? 'bg-amber-100 text-amber-900 hover:bg-amber-200/90 dark:bg-amber-900/50 dark:text-amber-100'
                  : 'bg-sky-100 text-sky-900 hover:bg-sky-200/90 dark:bg-sky-900/40 dark:text-sky-100'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{alert.message}</span>
            </button>
          )
        })}
        {alerts.length > 8 ? (
          <span className="text-xs text-amber-700 dark:text-amber-300 self-center px-1">
            +{alerts.length - 8}
          </span>
        ) : null}
      </div>
    </div>
  )
}
