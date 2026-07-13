'use client'

import { cn } from '@/lib/utils'

type Props = {
  id: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  'aria-label': string
  /** Cor do toggle ativo (integrações marketplace) */
  accent?: 'blue' | 'ifood' | 'quero'
}

const ACCENT_ON: Record<NonNullable<Props['accent']>, string> = {
  blue: 'bg-blue-500 shadow-blue-500/25',
  ifood: 'bg-[#EA1D2C] shadow-[#EA1D2C]/30',
  quero: 'bg-[#9B4DEE] shadow-[#9B4DEE]/30',
}

/** Toggle iOS — azul do tema quando ativo. */
export function StoreFormSwitch({
  id,
  checked,
  disabled,
  onChange,
  'aria-label': ariaLabel,
  accent = 'blue',
}: Props) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full shadow-inner transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        accent === 'ifood' && 'focus-visible:ring-[#EA1D2C]/40 dark:focus-visible:ring-offset-[#1a0a0c]',
        accent === 'quero' && 'focus-visible:ring-[#9B4DEE]/40 dark:focus-visible:ring-offset-[#14081f]',
        accent === 'blue' && 'focus-visible:ring-blue-500/40 dark:focus-visible:ring-offset-gray-900',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? ACCENT_ON[accent] : 'bg-gray-300 dark:bg-gray-600'
      )}
    >
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-transform duration-200',
          checked ? 'translate-x-[1.35rem]' : 'translate-x-0.5'
        )}
      />
    </button>
  )
}
