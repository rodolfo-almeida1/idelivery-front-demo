'use client'

import { createPortal } from 'react-dom'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import {
  waiterNativeOverlayClass,
  waiterNativePanelClass,
} from '@/lib/presencial/waiter-native-chrome'
import { cn } from '@/lib/utils/index'
import {
  Banknote,
  CreditCard,
  Globe,
  QrCode,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'

export const PAYMENT_TILES = [
  { value: 'CASH', label: 'Dinheiro', icon: Banknote, color: 'emerald' },
  { value: 'PIX', label: 'PIX', icon: QrCode, color: 'sky' },
  { value: 'CREDIT_CARD', label: 'Crédito', icon: CreditCard, color: 'violet' },
  { value: 'DEBIT_CARD', label: 'Débito', icon: Wallet, color: 'indigo' },
  { value: 'ONLINE', label: 'Online', icon: Globe, color: 'slate' },
] as const

export type PaymentTileValue = (typeof PAYMENT_TILES)[number]['value']

const tileActive: Record<string, string> = {
  emerald:
    'border-emerald-500 bg-emerald-500 text-white shadow-emerald-500/30 ring-emerald-500/20',
  sky: 'border-sky-500 bg-sky-500 text-white shadow-sky-500/30 ring-sky-500/20',
  violet:
    'border-violet-500 bg-violet-500 text-white shadow-violet-500/30 ring-violet-500/20',
  indigo:
    'border-indigo-500 bg-indigo-500 text-white shadow-indigo-500/30 ring-indigo-500/20',
  slate:
    'border-slate-600 bg-slate-600 text-white shadow-slate-500/30 ring-slate-500/20',
}

const tileIdle =
  'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-gray-300 dark:hover:border-gray-500 hover:shadow-md'

export function PaymentMethodGrid({
  value,
  onChange,
  compact,
}: {
  value: string
  onChange: (v: PaymentTileValue) => void
  compact?: boolean
}) {
  return (
    <div className={cn('grid gap-2', compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3')}>
      {PAYMENT_TILES.map((tile) => {
        const Icon = tile.icon
        const active = value === tile.value
        return (
          <button
            key={tile.value}
            type="button"
            onClick={() => onChange(tile.value)}
            className={cn(
              'flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-3 min-h-[72px] transition-all duration-200 shadow-sm ring-2 ring-transparent',
              active ? tileActive[tile.color] : tileIdle
            )}
          >
            <Icon className={cn('shrink-0', compact ? 'h-5 w-5' : 'h-6 w-6')} />
            <span className={cn('font-semibold', compact ? 'text-[11px]' : 'text-xs')}>
              {tile.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function MoneyField({
  label,
  hint,
  value,
  onChange,
  placeholder = '0,00',
  size = 'lg',
  autoFocus,
  multiline,
}: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  size?: 'md' | 'lg'
  autoFocus?: boolean
  multiline?: boolean
}) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
      {multiline ? (
        <textarea
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={2}
          className="w-full rounded-2xl border-2 border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900/50 px-4 py-3 text-sm text-gray-900 dark:text-white resize-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none transition-all"
        />
      ) : (
        <div
          className={cn(
            'flex items-center rounded-2xl border-2 border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900/50 overflow-hidden focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all',
            size === 'lg' ? 'h-14' : 'h-11'
          )}
        >
          <span
            className={cn(
              'pl-4 font-semibold text-gray-500 dark:text-gray-400 shrink-0',
              size === 'lg' ? 'text-lg' : 'text-base'
            )}
          >
            R$
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={cn(
              'flex-1 bg-transparent border-0 outline-none font-mono tabular-nums text-gray-900 dark:text-white pr-4',
              size === 'lg' ? 'text-2xl' : 'text-lg'
            )}
          />
        </div>
      )}
      {hint ? <p className="text-xs text-gray-500 dark:text-gray-400">{hint}</p> : null}
    </div>
  )
}

const QUICK_AMOUNTS = [10, 20, 50, 100, 200]

export function QuickMoneyPad({
  onPick,
  exactAmount,
}: {
  onPick: (amount: number) => void
  exactAmount?: number
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
        Atalhos
      </p>
      <div className="flex flex-wrap gap-2">
        {exactAmount !== undefined && exactAmount > 0 && (
          <button
            type="button"
            onClick={() => onPick(exactAmount)}
            className="px-3 py-2 rounded-xl text-sm font-semibold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 transition-colors"
          >
            Valor exato
          </button>
        )}
        {QUICK_AMOUNTS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            className="px-3 py-2 rounded-xl text-sm font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            +{n}
          </button>
        ))}
      </div>
    </div>
  )
}

export function TotalDisplay({
  label = 'Total a receber',
  amount,
  sublabel,
}: {
  label?: string
  amount: number
  sublabel?: string
}) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-950 dark:to-slate-900 text-white p-5 shadow-lg">
      <p className="text-sm font-medium text-slate-300">{label}</p>
      {sublabel ? <p className="text-xs text-slate-400 mt-0.5">{sublabel}</p> : null}
      <p className="text-4xl sm:text-5xl font-bold tabular-nums tracking-tight mt-2">
        {formatCurrency(amount)}
      </p>
    </div>
  )
}

export function CashModal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  accent = 'emerald',
  children,
  footer,
  wide,
  /** Acima de modais do salão (z-60) — ex.: fechar conta dentro do PDV. */
  elevated = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  icon?: LucideIcon
  accent?: 'emerald' | 'amber' | 'slate' | 'rose'
  children: React.ReactNode
  footer?: React.ReactNode
  wide?: boolean
  elevated?: boolean
}) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)

  if (!open) return null

  const headerGrad = {
    emerald: 'from-emerald-600 to-teal-700',
    amber: 'from-amber-500 to-orange-600',
    slate: 'from-slate-700 to-slate-900',
    rose: 'from-rose-600 to-pink-700',
  }[accent]

  const overlay = (
    <div
      className={
        native
          ? waiterNativeOverlayClass(elevated ? 'z-[85]' : 'z-[80]')
          : cn(
              'fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm max-w-[100vw] overflow-hidden',
              elevated ? 'z-[80]' : 'z-50'
            )
      }
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={
          native
            ? waiterNativePanelClass(wide ? 'max-w-xl' : 'max-w-md')
            : cn(
                'bg-white dark:bg-gray-900 w-full shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden min-w-0',
                'rounded-t-3xl sm:rounded-3xl border border-gray-200/80 dark:border-gray-700',
                wide ? 'sm:max-w-xl' : 'sm:max-w-md'
              )
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={cn(
            'bg-gradient-to-r text-white shrink-0',
            headerGrad,
            native ? 'px-4 pb-3 pt-3' : 'px-5 py-4'
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {Icon ? (
                <div className="p-2.5 rounded-xl bg-white/20 shrink-0">
                  <Icon className="h-6 w-6" />
                </div>
              ) : null}
              <div className="min-w-0">
                <h2 className="text-lg font-bold truncate">{title}</h2>
                {subtitle ? (
                  <p className="text-sm text-white/85 mt-0.5 truncate">{subtitle}</p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25 transition-colors shrink-0"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-5 space-y-4">{children}</div>
        {footer ? (
          <div
            className={cn(
              'shrink-0 p-4 pt-0 border-t border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-900/80',
              native && 'pb-[max(1rem,env(safe-area-inset-bottom,0px))]'
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  )

  if (elevated && typeof document !== 'undefined') {
    return createPortal(overlay, document.body)
  }
  return overlay
}

export function ActionTile({
  label,
  description,
  icon: Icon,
  onClick,
  variant = 'default',
}: {
  label: string
  description?: string
  icon: LucideIcon
  onClick: () => void
  variant?: 'default' | 'supply' | 'withdrawal' | 'danger'
}) {
  const styles = {
    default:
      'border-gray-200 dark:border-gray-700 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/50 dark:hover:bg-emerald-900/10',
    supply:
      'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-900/20 hover:bg-emerald-100 dark:hover:bg-emerald-900/30',
    withdrawal:
      'border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30',
    danger:
      'border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-900/20 hover:bg-rose-100 dark:hover:bg-rose-900/30',
  }[variant]

  const iconStyles = {
    default: 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300',
    supply: 'bg-emerald-500 text-white',
    withdrawal: 'bg-amber-500 text-white',
    danger: 'bg-rose-600 text-white',
  }[variant]

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-2 rounded-2xl border-2 p-4 min-h-[100px] transition-all duration-200 hover:shadow-md active:scale-[0.98] w-full',
        styles
      )}
    >
      <div className={cn('p-3 rounded-xl', iconStyles)}>
        <Icon className="h-6 w-6" />
      </div>
      <span className="text-sm font-semibold text-gray-900 dark:text-white text-center">
        {label}
      </span>
      {description ? (
        <span className="text-[11px] text-gray-500 dark:text-gray-400 text-center leading-tight">
          {description}
        </span>
      ) : null}
    </button>
  )
}

export function ReconciliationBanner({
  expected,
  counted,
}: {
  expected: number
  counted: number | null
}) {
  if (counted === null || counted === undefined || Number.isNaN(counted)) return null
  const diff = Math.round((counted - expected) * 100) / 100
  const ok = Math.abs(diff) <= 0.01
  return (
    <div
      className={cn(
        'rounded-2xl p-4 border-2',
        ok
          ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-900/25 dark:border-emerald-700'
          : diff > 0
            ? 'border-blue-300 bg-blue-50 dark:bg-blue-900/25 dark:border-blue-700'
            : 'border-rose-300 bg-rose-50 dark:bg-rose-900/25 dark:border-rose-700'
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-400">
        Conferência
      </p>
      <div className="grid grid-cols-3 gap-2 mt-2 text-center">
        <div>
          <p className="text-[10px] text-gray-500">Esperado</p>
          <p className="font-bold tabular-nums text-sm">{formatCurrency(expected)}</p>
        </div>
        <div>
          <p className="text-[10px] text-gray-500">Contado</p>
          <p className="font-bold tabular-nums text-sm">{formatCurrency(counted)}</p>
        </div>
        <div>
          <p className="text-[10px] text-gray-500">Diferença</p>
          <p
            className={cn(
              'font-bold tabular-nums text-sm',
              ok ? 'text-emerald-600' : diff > 0 ? 'text-blue-600' : 'text-rose-600'
            )}
          >
            {ok ? 'OK' : formatCurrency(diff)}
          </p>
        </div>
      </div>
    </div>
  )
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="flex p-1 rounded-2xl bg-gray-100 dark:bg-gray-800 gap-1">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            'flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold transition-all',
            value === opt.value
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function CashRegisterLoading() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 flex items-center justify-center">
        <Banknote className="h-6 w-6 text-emerald-600 animate-pulse" />
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400">Carregando caixa…</p>
    </div>
  )
}
