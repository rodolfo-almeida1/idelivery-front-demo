'use client'

import { Receipt, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import type { PublicMenuTheme } from '@/lib/menu/public-menu-theme'

export type MesaQrTab = 'menu' | 'comanda'

type Props = {
  tab: MesaQrTab
  onTabChange: (tab: MesaQrTab) => void
  theme: PublicMenuTheme
  comandaTotal: number | null
  comandaItemCount: number
  cartCount: number
  onOpenCart: () => void
}

export function MesaQrBottomNav({
  tab,
  onTabChange,
  theme,
  comandaTotal,
  comandaItemCount,
  cartCount,
  onOpenCart,
}: Props) {
  const tabBtn = (active: boolean) =>
    cn(
      'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 min-h-[52px] transition-colors',
      active ? 'text-white' : ''
    )

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur-md"
      style={{
        backgroundColor: theme.isDark ? 'rgba(15,15,15,0.96)' : 'rgba(255,255,255,0.96)',
        borderColor: theme.cardBorder,
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-lg mx-auto flex items-stretch px-2 pt-1">
        <button
          type="button"
          onClick={() => onTabChange('menu')}
          className={tabBtn(tab === 'menu')}
          style={
            tab === 'menu'
              ? { backgroundColor: theme.accentColor, borderRadius: '12px 12px 0 0' }
              : { color: theme.textSecondary }
          }
        >
          <UtensilsCrossed className="h-5 w-5" />
          <span className="text-[11px] font-semibold">Cardápio</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('comanda')}
          className={tabBtn(tab === 'comanda')}
          style={
            tab === 'comanda'
              ? { backgroundColor: theme.accentColor, borderRadius: '12px 12px 0 0' }
              : { color: theme.textSecondary }
          }
        >
          <span className="relative">
            <Receipt className="h-5 w-5" />
            {comandaItemCount > 0 ? (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                {comandaItemCount > 9 ? '9+' : comandaItemCount}
              </span>
            ) : null}
          </span>
          <span className="text-[11px] font-semibold">Comanda</span>
          {comandaTotal != null && comandaTotal > 0 ? (
            <span className="text-[10px] font-bold tabular-nums opacity-90">
              {formatCurrency(comandaTotal)}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className={tabBtn(false)}
          style={{ color: theme.textSecondary }}
        >
          <span className="relative">
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 ? (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            ) : null}
          </span>
          <span className="text-[11px] font-semibold">Carrinho</span>
        </button>
      </div>
    </nav>
  )
}
