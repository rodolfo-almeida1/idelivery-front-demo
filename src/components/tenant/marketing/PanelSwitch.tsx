'use client'

import { cn } from '@/lib/utils'
import { tenantPanelAccent } from '@/lib/tenant/tenant-panel-styles'

export function PanelSwitch({
  id,
  checked,
  disabled,
  onChange,
  label,
}: {
  id: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
  label?: string
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label || id}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={cn(
          'relative inline-flex h-8 w-[3.25rem] shrink-0 rounded-full transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40',
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
          checked ? tenantPanelAccent.switchOn : 'bg-gray-300 dark:bg-gray-600'
        )}
      >
        <span
          className={cn(
            'pointer-events-none absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[1.35rem]' : 'translate-x-1'
          )}
        />
      </button>
      {label ? (
        <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
      ) : null}
    </div>
  )
}
