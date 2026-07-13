import { CheckCircle2, AlertTriangle } from 'lucide-react'

export function IntegrationStatusBadge(enabled: boolean, okLabel: string, failLabel: string) {
  return enabled ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-100 text-green-700 px-2 py-1 text-xs font-semibold dark:bg-green-900/30 dark:text-green-300">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {okLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-700 px-2 py-1 text-xs font-semibold dark:bg-amber-900/30 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5" />
      {failLabel}
    </span>
  )
}
