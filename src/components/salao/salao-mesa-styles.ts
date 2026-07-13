import type { SalaoMesaWithComanda } from '@/lib/presencial/types'
import { cn } from '@/lib/utils'

export function mesaCardClass(
  mesa: SalaoMesaWithComanda,
  selected?: boolean,
  qrAttentionPulse?: boolean
) {
  const billRequested =
    mesa.status === 'BILL_REQUESTED' || Boolean(mesa.openComanda?.billRequestedAt)
  const occupied = !billRequested && (mesa.status === 'OCCUPIED' || Boolean(mesa.openComanda))
  return cn(
    'relative flex flex-col items-center justify-center min-h-[108px] p-4 rounded-2xl border-2 transition-all duration-200 text-left w-full',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2',
    qrAttentionPulse &&
      'ring-4 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950 animate-pulse border-blue-500',
    billRequested
      ? 'border-blue-400/90 bg-gradient-to-br from-blue-50 to-blue-100/80 dark:from-blue-950/40 dark:to-blue-950/20 dark:border-blue-600/70 shadow-md shadow-blue-500/15'
      : occupied
        ? 'border-amber-400/90 bg-gradient-to-br from-amber-50 to-orange-50/80 dark:from-amber-950/40 dark:to-orange-950/20 dark:border-amber-600/70 hover:border-amber-500 shadow-md shadow-amber-500/10'
        : 'border-emerald-400/70 bg-gradient-to-br from-emerald-50 to-teal-50/60 dark:from-emerald-950/30 dark:to-teal-950/20 dark:border-emerald-600/60 hover:border-emerald-500 shadow-sm hover:shadow-md',
    selected && 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950 scale-[1.02]'
  )
}

export function mesaStatusLabel(mesa: SalaoMesaWithComanda) {
  if (mesa.status === 'BILL_REQUESTED' || mesa.openComanda?.billRequestedAt) return 'Conta'
  if (mesa.openComanda?.qrPending) return 'Pedido QR'
  if (mesa.openComanda) {
    if (mesa.openComanda.readyItemsCount > 0) return 'Pronto'
    if ((mesa.openComanda.draftKitchenCount ?? 0) > 0) return 'P/ cozinha'
    if ((mesa.openComanda.draftBarCount ?? 0) > 0) return 'P/ copa'
    if (mesa.openComanda.draftItemsCount > 0) return 'P/ produção'
    return 'Em uso'
  }
  return mesa.status === 'OCCUPIED' ? 'Ocupada' : 'Livre'
}

export function mesaStatusBadgeClass(mesa: SalaoMesaWithComanda) {
  if (mesa.status === 'BILL_REQUESTED' || mesa.openComanda?.billRequestedAt) {
    return 'bg-blue-200/90 text-blue-900 dark:bg-blue-800/80 dark:text-blue-100'
  }
  if (mesa.openComanda || mesa.status === 'OCCUPIED') {
    return 'bg-amber-200/90 text-amber-900 dark:bg-amber-800/80 dark:text-amber-100'
  }
  return 'bg-emerald-200/90 text-emerald-900 dark:bg-emerald-800/80 dark:text-emerald-100'
}
