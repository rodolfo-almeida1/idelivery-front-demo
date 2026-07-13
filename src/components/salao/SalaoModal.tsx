'use client'

import { useEffect } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'
import {
  waiterNativeModalHeaderClass,
  waiterNativeOverlayClass,
  waiterNativePanelClass,
} from '@/lib/presencial/waiter-native-chrome'
import { cn } from '@/lib/utils'

export function SalaoModal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  size = 'default',
  embedded = false,
  hideHeader = false,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  icon?: LucideIcon
  /** `pedidos`: modal largo para cardápio + comanda lado a lado. */
  size?: 'default' | 'pedidos'
  /** Tela cheia sem overlay (rotas do app garçom). */
  embedded?: boolean
  hideHeader?: boolean
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const surface = useSalaoSurface()
  const native = isWaiterNativeSurface(surface)

  useEffect(() => {
    if (!open || !native || typeof document === 'undefined') return
    const html = document.documentElement
    const prev = html.style.overflow
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prev
    }
  }, [open, native])

  if (!open) return null

  const panelClass = embedded
    ? 'flex h-full min-h-0 w-full flex-col overflow-hidden bg-white dark:bg-gray-900'
    : native
      ? waiterNativePanelClass()
      : cn(
          'bg-white dark:bg-gray-900 w-full shadow-2xl flex flex-col max-h-[94vh] sm:max-h-[92vh] overflow-hidden min-w-0',
          'rounded-t-3xl sm:rounded-3xl border border-gray-200/80 dark:border-gray-700',
          size === 'pedidos' ? 'sm:max-w-7xl' : 'sm:max-w-4xl'
        )

  const panelBody = (
    <div className={panelClass} onClick={(e) => e.stopPropagation()}>
        {!hideHeader ? (
        <div
          className={
            native && !embedded
              ? waiterNativeModalHeaderClass()
              : embedded
                ? 'shrink-0 border-b border-gray-200 dark:border-gray-700 bg-gray-50 px-3 py-2 dark:bg-gray-800/80'
                : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white px-5 py-4 shrink-0'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {Icon && !embedded ? (
                <div className="p-2.5 rounded-xl bg-white/20 shrink-0">
                  <Icon className="h-6 w-6" />
                </div>
              ) : null}
              <div className="min-w-0">
                {!embedded ? (
                  <h2 className="text-lg font-bold truncate">{title}</h2>
                ) : null}
                {subtitle ? (
                  <p
                    className={cn(
                      'truncate',
                      embedded
                        ? 'text-xs text-gray-600 dark:text-gray-400'
                        : 'text-sm text-white/85 mt-0.5'
                    )}
                  >
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>
            {!embedded ? (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors shrink-0"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
            ) : null}
          </div>
        </div>
        ) : null}
        <div
          className={cn(
            'flex-1 min-h-0',
            size === 'pedidos'
              ? 'flex flex-col overflow-hidden p-3 sm:p-4'
              : 'overflow-y-auto p-4 sm:p-5'
          )}
        >
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              'shrink-0 border-t border-gray-200 dark:border-gray-700 p-3 sm:p-4 bg-gray-50/80 dark:bg-gray-900/80',
              native && 'pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]'
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
  )

  if (embedded) {
    return panelBody
  }

  return (
    <div
      className={
        native
          ? waiterNativeOverlayClass()
          : 'fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm max-w-[100vw] overflow-hidden'
      }
      role="dialog"
      aria-modal
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {panelBody}
    </div>
  )
}
