'use client'

import type { OrderSource } from '@prisma/client'
import { IfoodLogoMark, QueroDeliveryLogoMark } from '@/components/integrations/MarketplaceLogos'
import { orderSourceLabel } from '@/lib/constants/order-source'
import { cn } from '@/lib/utils'

type Props = {
  source: OrderSource | string | null | undefined
  /** Se true, não renderiza para CHECKOUT (menos ruído na lista) */
  hideCheckout?: boolean
  className?: string
  /** Só o selo (PDV compacto), sem texto */
  logoOnly?: boolean
}

export function OrderSourceBadge({ source, hideCheckout = true, className = '', logoOnly = false }: Props) {
  const s = (source || 'CHECKOUT') as OrderSource
  if (hideCheckout && s === 'CHECKOUT') return null

  const isIfood = s === 'IFOOD'
  const isQuero = s === 'QUERO_DELIVERY'
  const label = orderSourceLabel(s)

  if (isIfood) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md bg-[#EA1D2C]/10 px-1.5 py-0.5 ring-1 ring-[#EA1D2C]/25 dark:bg-[#EA1D2C]/20 dark:ring-[#EA1D2C]/35',
          className
        )}
        title={`Canal: ${label}`}
      >
        <IfoodLogoMark height={logoOnly ? 14 : 16} />
      </span>
    )
  }

  if (isQuero) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md bg-[#9B4DEE]/10 px-1.5 py-0.5 ring-1 ring-[#9B4DEE]/30 dark:bg-[#9B4DEE]/15 dark:ring-[#9B4DEE]/40',
          className
        )}
        title={`Canal: ${label}`}
      >
        <QueroDeliveryLogoMark height={logoOnly ? 13 : 15} />
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        'bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600',
        className
      )}
      title={`Canal: ${label}`}
    >
      {label}
    </span>
  )
}
