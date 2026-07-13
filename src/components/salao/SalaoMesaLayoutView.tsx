'use client'

import { useMemo } from 'react'
import { resolveMesaLayoutPositions } from '@/lib/presencial/mesa-layout'
import { mesaStatusBadgeClass, mesaStatusLabel } from '@/components/salao/salao-mesa-styles'
import { SalaoMesaCardActions } from '@/components/salao/SalaoMesaCardActions'
import type { SalaoMesaWithComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { formatCurrency } from '@/lib/utils/format'
import { cn } from '@/lib/utils'
import { mesaHotkeyLabel } from '@/lib/presencial/salao-mesa-hotkeys'

type Props = {
  snapshot: SalaoSnapshot
  mesaHotkeyMap?: Map<number, SalaoMesaWithComanda>
  selectedMesaId?: string | null
  qrAttentionMesaId?: string | null
  onOpenMesaPedidos: (mesa: SalaoMesaWithComanda) => void
  onOpenMesaConta: (mesa: SalaoMesaWithComanda) => void
  loading?: boolean
}

export function SalaoMesaLayoutView({
  snapshot,
  mesaHotkeyMap,
  selectedMesaId,
  qrAttentionMesaId = null,
  onOpenMesaPedidos,
  onOpenMesaConta,
  loading,
}: Props) {
  const positions = useMemo(
    () =>
      resolveMesaLayoutPositions(
        snapshot.mesas.map((m) => ({
          id: m.id,
          order: m.order,
          layoutX: m.layoutX ?? null,
          layoutY: m.layoutY ?? null,
        }))
      ),
    [snapshot.mesas]
  )

  const mesaById = useMemo(() => new Map(snapshot.mesas.map((m) => [m.id, m])), [snapshot.mesas])

  return (
    <div
      className="relative w-full rounded-2xl border border-blue-200 dark:border-blue-800 bg-gradient-to-br from-blue-50/40 to-slate-50 dark:from-blue-950/20 dark:to-gray-900/40 min-h-[360px]"
      style={{ aspectRatio: '16/10' }}
    >
      {positions.map((pos) => {
        const mesa = mesaById.get(pos.id)
        if (!mesa) return null
        const hasReservation = Boolean(mesa.upcomingReservation)
        const hotkey =
          mesaHotkeyMap && mesaHotkeyMap.size > 0 ? mesaHotkeyLabel(mesa, mesaHotkeyMap) : null
        return (
          <div
            key={pos.id}
            className={cn(
              'absolute z-10 flex flex-col min-w-[76px] max-w-[120px] px-1.5 py-1 rounded-xl border-2 shadow text-center transition-all',
              mesa.openComanda
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/50'
                : hasReservation
                  ? 'border-blue-400 bg-blue-50 dark:bg-blue-950/40'
                  : 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
              selectedMesaId === mesa.id && 'ring-2 ring-blue-500 ring-offset-2 scale-105',
              (Boolean(mesa.openComanda?.qrPending) || qrAttentionMesaId === mesa.id) &&
                'ring-4 ring-blue-500 animate-pulse border-blue-500 scale-105'
            )}
            style={{
              left: `${pos.layoutX}%`,
              top: `${pos.layoutY}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            {hotkey != null ? (
              <span className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[9px] font-black text-white shadow">
                {hotkey}
              </span>
            ) : null}
            <span className="font-bold text-xs truncate w-full">{mesa.name}</span>
            {mesa.openComanda ? (
              <span className="text-[10px] font-semibold text-amber-800 dark:text-amber-200 tabular-nums">
                {formatCurrency(mesa.openComanda.total)}
              </span>
            ) : hasReservation ? (
              <span className="text-[10px] text-blue-700 dark:text-blue-200 truncate w-full">
                {mesa.upcomingReservation!.guestName}
              </span>
            ) : (
              <span
                className={cn(
                  'inline-block text-[9px] font-semibold px-1 rounded-full',
                  mesaStatusBadgeClass(mesa)
                )}
              >
                {mesaStatusLabel(mesa)}
              </span>
            )}
            <SalaoMesaCardActions
              compact
              hasComanda={Boolean(mesa.openComanda)}
              loading={loading}
              onPedidos={() => onOpenMesaPedidos(mesa)}
              onConta={() => onOpenMesaConta(mesa)}
            />
          </div>
        )
      })}
    </div>
  )
}
