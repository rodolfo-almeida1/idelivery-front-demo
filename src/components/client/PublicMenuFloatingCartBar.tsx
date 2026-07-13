'use client'

import { ShoppingBag } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'

type Props = {
  visible: boolean
  subtotal: number
  primaryColor: string
  onOpen: () => void
}

/** Barra flutuante estilo Brendi — “Ver sacola” + total */
export function PublicMenuFloatingCartBar({ visible, subtotal, primaryColor, onOpen }: Props) {
  if (!visible || subtotal <= 0) return null

  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed inset-x-4 z-30 flex items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-white shadow-lg transition-transform active:scale-[0.98] sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2"
      style={{
        bottom: 'max(5.5rem, calc(env(safe-area-inset-bottom) + 4.5rem))',
        backgroundColor: primaryColor,
      }}
      aria-label="Ver sacola"
    >
      <span className="flex items-center gap-2 text-base font-bold">
        <ShoppingBag className="h-5 w-5 shrink-0" strokeWidth={2.25} />
        Ver sacola
      </span>
      <span className="text-base font-bold tabular-nums">{formatCurrency(subtotal)}</span>
    </button>
  )
}
