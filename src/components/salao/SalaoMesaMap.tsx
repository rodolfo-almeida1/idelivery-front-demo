'use client'

import { LayoutGrid, List, Plus, Receipt } from 'lucide-react'
import { SalaoMesaCardActions } from '@/components/salao/SalaoMesaCardActions'
import { formatCurrency } from '@/lib/utils/format'
import { balcaoComandaDisplayLabel } from '@/lib/presencial/balcao-display'
import type { SalaoBalcaoComanda, SalaoMesaWithComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { mesaCardClass, mesaStatusBadgeClass, mesaStatusLabel } from '@/components/salao/salao-mesa-styles'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { mesaHotkeyLabel } from '@/lib/presencial/salao-mesa-hotkeys'
import { isWaiterNativeSurface, useSalaoSurface } from '@/contexts/SalaoSurfaceContext'

type ExtraView = { id: 'plano'; label: string }

type Props = {
  snapshot: SalaoSnapshot
  viewMode: 'mapa' | 'lista'
  onViewModeChange: (mode: 'mapa' | 'lista') => void
  extraViewModes?: ExtraView[]
  activeExtraView?: 'plano'
  onExtraViewChange?: (id?: 'plano') => void
  selectedMesaId?: string | null
  selectedBalcaoId?: string | null
  /** Destaque temporário após pedido QR na mesa */
  qrAttentionMesaId?: string | null
  onOpenMesaPedidos: (mesa: SalaoMesaWithComanda) => void
  onOpenMesaConta: (mesa: SalaoMesaWithComanda) => void
  onOpenBalcaoPedidos: (comanda: SalaoBalcaoComanda) => void
  onOpenBalcaoConta: (comanda: SalaoBalcaoComanda) => void
  onOpenNewBalcao?: () => void
  showBalcao?: boolean
  loading?: boolean
  zoneFilter?: string | null
  onZoneFilterChange?: (zone: string | null) => void
  /** Mapa 1–9 para badge e atalho no PDV. */
  mesaHotkeyMap?: Map<number, SalaoMesaWithComanda>
}

function BalcaoCard({
  comanda,
  selected,
  loading,
  onPedidos,
  onConta,
}: {
  comanda: SalaoBalcaoComanda
  selected: boolean
  loading?: boolean
  onPedidos: () => void
  onConta: () => void
}) {
  return (
    <div
      className={cn(
        'flex flex-col min-h-[100px] min-w-0 overflow-hidden p-3 rounded-xl border-2 border-sky-400/80 bg-sky-50 dark:bg-sky-950/40 dark:border-sky-600/70 transition-all',
        selected && 'ring-2 ring-blue-500 ring-offset-2'
      )}
    >
      <span className="font-bold text-base text-gray-900 dark:text-white line-clamp-2">
        {balcaoComandaDisplayLabel(comanda)}
      </span>
      <span className="mt-1 text-sm font-bold text-sky-800 dark:text-sky-200">
        {formatCurrency(comanda.total)}
      </span>
      {comanda.itemsCount > 0 ? (
        <span className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
          {comanda.itemsCount} item(ns)
          {comanda.readyItemsCount > 0 ? ` · ${comanda.readyItemsCount} pronto(s)` : ''}
        </span>
      ) : null}
      <SalaoMesaCardActions
        hasComanda
        loading={loading}
        tone="balcao"
        onPedidos={onPedidos}
        onConta={onConta}
      />
    </div>
  )
}

export function SalaoMesaMap({
  snapshot,
  viewMode,
  onViewModeChange,
  selectedMesaId,
  selectedBalcaoId,
  qrAttentionMesaId = null,
  onOpenMesaPedidos,
  onOpenMesaConta,
  onOpenBalcaoPedidos,
  onOpenBalcaoConta,
  onOpenNewBalcao,
  showBalcao = true,
  loading,
  zoneFilter = null,
  onZoneFilterChange,
  extraViewModes,
  activeExtraView,
  onExtraViewChange,
  mesaHotkeyMap,
}: Props) {
  const surface = useSalaoSurface()
  const nativeChrome = isWaiterNativeSurface(surface)
  const planActive = activeExtraView === 'plano'
  const { mesas, balcaoComandas, zones } = snapshot
  const hideMesas = snapshot.modoBalcao && mesas.length === 0
  const filteredMesas = zoneFilter
    ? mesas.filter((m) => (m.zone ?? '').toLowerCase() === zoneFilter.toLowerCase())
    : mesas

  const mesaCountLabel = (
    <p className="text-xs text-gray-500 dark:text-gray-400">
      {showBalcao && balcaoComandas.length > 0 ? `${balcaoComandas.length} balcão · ` : ''}
      {filteredMesas.length}
      {zoneFilter ? `/${mesas.length}` : ''} mesa
      {mesas.length === 1 ? '' : 's'}
    </p>
  )

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      {!nativeChrome ? (
        <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
          <div className="flex gap-2 shrink-0">
            <Button
              type="button"
              variant={viewMode === 'mapa' && !planActive ? 'default' : 'outline'}
              size="sm"
              onClick={() => onViewModeChange('mapa')}
              className={viewMode === 'mapa' && !planActive ? 'bg-blue-600 hover:bg-blue-700' : ''}
            >
              <LayoutGrid className="h-4 w-4 mr-1.5" />
              Mapa
            </Button>
            <Button
              type="button"
              variant={viewMode === 'lista' && !planActive ? 'default' : 'outline'}
              size="sm"
              onClick={() => onViewModeChange('lista')}
              className={viewMode === 'lista' && !planActive ? 'bg-blue-600 hover:bg-blue-700' : ''}
            >
              <List className="h-4 w-4 mr-1.5" />
              Lista
            </Button>
            {extraViewModes?.map((ev) => (
              <Button
                key={ev.id}
                type="button"
                variant={planActive ? 'default' : 'outline'}
                size="sm"
                onClick={() => onExtraViewChange?.(ev.id)}
                className={planActive ? 'bg-blue-600 hover:bg-blue-700' : ''}
              >
                {ev.label}
              </Button>
            ))}
          </div>
          {mesaCountLabel}
        </div>
      ) : null}

      {zones.length > 0 && onZoneFilterChange ? (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onZoneFilterChange(null)}
            className={cn(
              'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors',
              !zoneFilter
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
            )}
          >
            Todas
          </button>
          {zones.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => onZoneFilterChange(z)}
              className={cn(
                'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors',
                zoneFilter === z
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
              )}
            >
              {z}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'mapa' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-3 [&>*]:min-w-0">
          {showBalcao && onOpenNewBalcao ? (
            <button
              type="button"
              disabled={loading}
              onClick={onOpenNewBalcao}
              className="flex flex-col items-center justify-center min-h-[88px] p-3 rounded-xl border-2 border-dashed border-sky-400 bg-sky-50/80 dark:bg-sky-950/30 dark:border-sky-600 text-sky-800 dark:text-sky-200 hover:bg-sky-100/90 dark:hover:bg-sky-950/50 transition-colors"
            >
              <Plus className="h-6 w-6 mb-1" />
              <span className="text-xs font-bold text-center leading-tight">Nova venda balcão</span>
            </button>
          ) : null}
          {showBalcao
            ? balcaoComandas.map((c) => (
                <BalcaoCard
                  key={c.id}
                  comanda={c}
                  selected={selectedBalcaoId === c.id}
                  loading={loading}
                  onPedidos={() => onOpenBalcaoPedidos(c)}
                  onConta={() => onOpenBalcaoConta(c)}
                />
              ))
            : null}
          {!hideMesas
            ? filteredMesas.map((mesa) => {
                const hotkey =
                  mesaHotkeyMap && mesaHotkeyMap.size > 0
                    ? mesaHotkeyLabel(mesa, mesaHotkeyMap)
                    : null
                return (
                <div
                  key={mesa.id}
                  className={cn(
                    mesaCardClass(
                      mesa,
                      selectedMesaId === mesa.id,
                      Boolean(mesa.openComanda?.qrPending) || qrAttentionMesaId === mesa.id
                    ),
                    'relative flex flex-col min-h-[128px] min-w-0 overflow-hidden !items-stretch !justify-between p-3 gap-1'
                  )}
                >
                  {hotkey != null ? (
                    <span
                      className="absolute top-2 left-2 z-[1] flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-[11px] font-black text-white shadow-sm"
                      title={`Atalho tecla ${hotkey}`}
                    >
                      {hotkey}
                    </span>
                  ) : null}
                  <div className="flex flex-col items-center text-center w-full min-w-0">
                    <span className="font-bold text-base sm:text-lg text-gray-900 dark:text-white truncate max-w-full">
                      {mesa.name}
                    </span>
                    {mesa.zone ? (
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 truncate max-w-full">
                        {mesa.zone}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                        mesaStatusBadgeClass(mesa)
                      )}
                    >
                      {mesaStatusLabel(mesa)}
                    </span>
                    {mesa.openComanda ? (
                      <span className="mt-1 text-sm font-bold text-gray-800 dark:text-gray-200 tabular-nums">
                        {formatCurrency(mesa.openComanda.total)}
                      </span>
                    ) : null}
                    {mesa.openComanda && mesa.openComanda.itemsCount > 0 ? (
                      <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2 leading-snug">
                        {mesa.openComanda.itemsCount} item(ns)
                        {mesa.openComanda.readyItemsCount > 0
                          ? ` · ${mesa.openComanda.readyItemsCount} pronto(s)`
                          : ''}
                        {mesa.openComanda.draftItemsCount > 0
                          ? ` · ${mesa.openComanda.draftItemsCount} p/ cozinha`
                          : ''}
                      </span>
                    ) : null}
                  </div>
                  <SalaoMesaCardActions
                    hasComanda={Boolean(mesa.openComanda)}
                    loading={loading}
                    onPedidos={() => onOpenMesaPedidos(mesa)}
                    onConta={() => onOpenMesaConta(mesa)}
                  />
                </div>
              )})
            : null}
        </div>
      ) : (
        <div className="space-y-4">
          {showBalcao ? (
            <div className="rounded-xl border border-sky-200 dark:border-sky-800 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 py-2 bg-sky-50 dark:bg-sky-950/40 border-b border-sky-100 dark:border-sky-900">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200 flex items-center gap-1.5">
                  <Receipt className="h-3.5 w-3.5" />
                  Balcão
                </h3>
                {onOpenNewBalcao ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onOpenNewBalcao}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Nova venda
                  </button>
                ) : null}
              </div>
              {balcaoComandas.length === 0 ? (
                <p className="px-4 py-6 text-sm text-center text-gray-500 dark:text-gray-400">
                  Nenhuma comanda de balcão aberta.
                </p>
              ) : (
                <div className="divide-y divide-sky-100 dark:divide-sky-900">
                  {balcaoComandas.map((c) => (
                    <div
                      key={c.id}
                      className={cn(
                        'w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-sky-50/80 dark:hover:bg-sky-950/30 transition-colors',
                        selectedBalcaoId === c.id && 'bg-sky-100/80 dark:bg-sky-950/50'
                      )}
                    >
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {balcaoComandaDisplayLabel(c)}
                        </p>
                        <span className="font-bold text-sky-800 dark:text-sky-200 text-sm">
                          {formatCurrency(c.total)}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          disabled={loading}
                          className="h-8 text-xs bg-sky-600 hover:bg-sky-700"
                          onClick={() => onOpenBalcaoPedidos(c)}
                        >
                          Pedido
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          className="h-8 text-xs"
                          onClick={() => onOpenBalcaoConta(c)}
                        >
                          Conta
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {!hideMesas ? (
            <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden divide-y divide-gray-100 dark:divide-gray-800">
              {filteredMesas.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-gray-500">
                  {mesas.length === 0
                    ? 'Nenhuma mesa cadastrada. Configure em Salão → Mesas.'
                    : 'Nenhuma mesa nesta zona.'}
                </p>
              ) : (
                filteredMesas.map((mesa) => {
                  const hotkey =
                    mesaHotkeyMap && mesaHotkeyMap.size > 0
                      ? mesaHotkeyLabel(mesa, mesaHotkeyMap)
                      : null
                  return (
                  <div
                    key={mesa.id}
                    className={cn(
                      'w-full flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors',
                      selectedMesaId === mesa.id && 'bg-blue-50 dark:bg-blue-950/30'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {hotkey != null ? (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-[11px] font-black text-white">
                          {hotkey}
                        </span>
                      ) : null}
                      <div className="min-w-0">
                      <p className="font-semibold text-gray-900 dark:text-white">{mesa.name}</p>
                      <p className="text-xs text-gray-500">{mesaStatusLabel(mesa)}</p>
                      {mesa.openComanda ? (
                        <p className="text-sm font-bold text-gray-800 dark:text-gray-200 mt-0.5">
                          {formatCurrency(mesa.openComanda.total)}
                        </p>
                      ) : null}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={loading}
                        className="h-8 text-xs bg-blue-600 hover:bg-blue-700"
                        onClick={() => onOpenMesaPedidos(mesa)}
                      >
                        Pedido
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loading || !mesa.openComanda}
                        className="h-8 text-xs"
                        onClick={() => onOpenMesaConta(mesa)}
                      >
                        Conta
                      </Button>
                    </div>
                  </div>
                )})
              )}
            </div>
          ) : null}
        </div>
      )}

      {hideMesas && showBalcao && balcaoComandas.length === 0 && !onOpenNewBalcao ? (
        <div className="rounded-2xl border border-dashed border-sky-300 dark:border-sky-700 p-8 text-center text-sm text-gray-500">
          Modo balcão — abra uma comanda para começar.
        </div>
      ) : null}

      {!hideMesas && mesas.length === 0 && !showBalcao ? (
        <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-600 p-8 text-center text-sm text-gray-500">
          Nenhuma mesa cadastrada. Configure em Salão → Mesas.
        </div>
      ) : null}
    </div>
  )
}
