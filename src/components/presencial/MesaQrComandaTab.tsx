'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BellRing,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import Image from 'next/image'
import { formatCurrency } from '@/lib/utils/format'
import { kitchenStatusBadgeClass, kitchenStatusLabel } from '@/lib/presencial/comanda-kitchen-ui'
import { cn } from '@/lib/utils'
import { PUBLIC_MENU_BRENDI_GUTTER } from '@/components/client/PublicMenuBrendiRow'
import type { PublicMenuTheme } from '@/lib/menu/public-menu-theme'

export type MesaQrComandaItem = {
  id: string
  productId: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes: string | null
  kitchenStatus: string
  prepDestination?: string | null
  prepStationSlug?: string | null
  prepStationName?: string | null
  createdAt: string
  product: { id: string; name: string; image: string | null }
}

export type MesaQrComandaState = {
  id: string
  displayNumber?: number | null
  subtotal: number
  discount: number
  serviceFeePct?: number | null
  serviceFeeAmt: number
  total: number
  billRequestedAt: string | null
  items: MesaQrComandaItem[]
}

type Props = {
  theme: PublicMenuTheme
  mesaName: string
  comanda: MesaQrComandaState | null
  loading?: boolean
  requestingBill?: boolean
  onRefresh: () => void
  onRequestBill: () => void
  onReorder: (item: MesaQrComandaItem) => void
  onGoMenu: () => void
}

function reorderCandidates(items: MesaQrComandaItem[]): MesaQrComandaItem[] {
  const seen = new Set<string>()
  const out: MesaQrComandaItem[] = []
  for (const item of items) {
    if (item.kitchenStatus === 'CANCELLED') continue
    const key = `${item.productId}:${item.notes ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
    if (out.length >= 12) break
  }
  return out
}

function reorderKey(source: 'quick' | 'list', itemId: string) {
  return `${source}:${itemId}`
}

export function MesaQrComandaTab({
  theme,
  mesaName,
  comanda,
  loading,
  requestingBill,
  onRefresh,
  onRequestBill,
  onReorder,
  onGoMenu,
}: Props) {
  const [pendingReorderKey, setPendingReorderKey] = useState<string | null>(null)

  const quickItems = useMemo(
    () => (comanda ? reorderCandidates(comanda.items) : []),
    [comanda]
  )

  useEffect(() => {
    if (!pendingReorderKey) return
    const timer = setTimeout(() => setPendingReorderKey(null), 4000)
    return () => clearTimeout(timer)
  }, [pendingReorderKey])

  const handleReorderTap = (source: 'quick' | 'list', item: MesaQrComandaItem) => {
    const key = reorderKey(source, item.id)
    if (pendingReorderKey === key) {
      setPendingReorderKey(null)
      onReorder(item)
      return
    }
    setPendingReorderKey(key)
  }

  if (!comanda || comanda.items.length === 0) {
    return (
      <div className={cn('max-w-lg mx-auto px-4 py-12 text-center', PUBLIC_MENU_BRENDI_GUTTER)}>
        <div
          className="rounded-3xl border p-8"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
        >
          <ReceiptIcon theme={theme} />
          <h2 className="text-xl font-bold mt-4" style={{ color: theme.textPrimary }}>
            Sua comanda
          </h2>
          <p className="text-sm mt-2 leading-relaxed" style={{ color: theme.textSecondary }}>
            Ainda não há itens em {mesaName}. Escolha no cardápio e envie o primeiro pedido.
          </p>
          <button
            type="button"
            onClick={onGoMenu}
            className="mt-6 w-full py-3.5 rounded-2xl text-white font-semibold shadow-lg"
            style={{ backgroundColor: theme.accentColor }}
          >
            Ver cardápio
          </button>
        </div>
      </div>
    )
  }

  const billRequested = Boolean(comanda.billRequestedAt)

  return (
    <div className={cn('max-w-lg mx-auto pb-4 space-y-4', PUBLIC_MENU_BRENDI_GUTTER)}>
      <div
        className="rounded-3xl p-5 shadow-lg border overflow-hidden relative"
        style={{
          background: `linear-gradient(135deg, ${theme.accentColor} 0%, ${theme.accentColor}cc 100%)`,
          borderColor: 'transparent',
        }}
      >
        <div className="flex items-start justify-between gap-3 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
              {mesaName}
              {comanda.displayNumber != null ? ` · #${comanda.displayNumber}` : ''}
            </p>
            <p className="text-3xl font-black tabular-nums mt-1">{formatCurrency(comanda.total)}</p>
            <p className="text-xs opacity-90 mt-1">
              {comanda.items.reduce((s, i) => s + i.quantity, 0)} itens no consumo
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center shrink-0"
            aria-label="Atualizar comanda"
          >
            <RefreshCw className={cn('h-5 w-5', loading && 'animate-spin')} />
          </button>
        </div>
        {billRequested ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm text-white">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>Conta solicitada — a equipe já foi avisada.</span>
          </div>
        ) : null}
      </div>

      {quickItems.length > 0 ? (
        <section>
          <div className="flex items-center gap-2 mb-2 px-1">
            <Sparkles className="h-4 w-4" style={{ color: theme.accentColor }} />
            <h3 className="text-sm font-bold" style={{ color: theme.textPrimary }}>
              Pedir de novo
            </h3>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none -mx-1 px-1">
            {quickItems.map((item) => {
              const key = reorderKey('quick', item.id)
              const pending = pendingReorderKey === key
              return (
              <button
                key={`${item.productId}-${item.id}`}
                type="button"
                onClick={() => handleReorderTap('quick', item)}
                className={cn(
                  'shrink-0 w-[132px] rounded-2xl border p-3 text-left transition-all active:scale-[0.98]',
                  pending && 'ring-2 ring-offset-1 scale-[1.02]'
                )}
                style={{
                  backgroundColor: pending ? `${theme.accentColor}18` : theme.cardBg,
                  borderColor: pending ? theme.accentColor : theme.cardBorder,
                }}
              >
                {item.product.image ? (
                  <div className="relative h-14 w-full rounded-xl overflow-hidden mb-2 bg-black/5">
                    <Image
                      src={item.product.image}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="132px"
                    />
                  </div>
                ) : (
                  <div
                    className="h-14 w-full rounded-xl mb-2 flex items-center justify-center text-lg font-bold"
                    style={{ backgroundColor: theme.surfaceMuted, color: theme.accentColor }}
                  >
                    {item.product.name.slice(0, 1)}
                  </div>
                )}
                <p
                  className="text-xs font-semibold line-clamp-2 leading-tight"
                  style={{ color: theme.textPrimary }}
                >
                  {item.product.name}
                </p>
                <p className="text-[10px] mt-1 tabular-nums" style={{ color: theme.textMuted }}>
                  {formatCurrency(item.unitPrice)}
                </p>
                <span
                  className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-bold"
                  style={{ color: theme.accentColor }}
                >
                  {pending ? (
                    <>Toque de novo p/ confirmar</>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      Pedir de novo
                    </>
                  )}
                </span>
              </button>
            )})}
          </div>
        </section>
      ) : null}

      <section
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
      >
        <div
          className="px-4 py-3 border-b flex justify-between items-center"
          style={{ borderColor: theme.cardBorder }}
        >
          <h3 className="font-bold text-sm" style={{ color: theme.textPrimary }}>
            Consumo
          </h3>
          <span className="text-xs" style={{ color: theme.textMuted }}>
            Atualiza a cada poucos segundos
          </span>
        </div>
        <ul className="divide-y max-h-[min(50vh,420px)] overflow-y-auto" style={{ borderColor: theme.cardBorder }}>
          {comanda.items.map((item) => {
            const listKey = reorderKey('list', item.id)
            const listPending = pendingReorderKey === listKey
            return (
            <li
              key={item.id}
              className="px-4 py-3 flex gap-3"
              style={{ borderColor: theme.cardBorder }}
            >
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm" style={{ color: theme.textPrimary }}>
                  <span className="tabular-nums">{item.quantity}×</span> {item.product.name}
                </p>
                {item.notes ? (
                  <p className="text-xs mt-0.5" style={{ color: theme.textMuted }}>
                    {item.notes}
                  </p>
                ) : null}
                {item.kitchenStatus && item.kitchenStatus !== 'DRAFT' ? (
                  <span
                    className={cn(
                      'inline-block mt-1.5 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded',
                      kitchenStatusBadgeClass(item.kitchenStatus)
                    )}
                  >
                    {kitchenStatusLabel(item.kitchenStatus, {
                      prepStationSlug: item.prepStationSlug,
                      prepStationName: item.prepStationName,
                      prepDestination: item.prepDestination,
                    })}
                  </span>
                ) : null}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-bold text-sm tabular-nums" style={{ color: theme.textPrimary }}>
                  {formatCurrency(item.totalPrice)}
                </p>
                <button
                  type="button"
                  className={cn(
                    'text-[10px] font-semibold mt-1 px-2 py-1 rounded-lg transition-colors',
                    listPending && 'text-white'
                  )}
                  style={
                    listPending
                      ? { backgroundColor: theme.accentColor }
                      : { color: theme.accentColor }
                  }
                  onClick={() => handleReorderTap('list', item)}
                >
                  {listPending ? 'Confirmar?' : 'Repetir'}
                </button>
              </div>
            </li>
          )})}
        </ul>
        <div className="px-4 py-3 space-y-1.5 border-t text-sm" style={{ borderColor: theme.cardBorder }}>
          <div className="flex justify-between" style={{ color: theme.textSecondary }}>
            <span>Subtotal</span>
            <span className="tabular-nums">{formatCurrency(comanda.subtotal)}</span>
          </div>
          {comanda.discount > 0 ? (
            <div className="flex justify-between text-emerald-600">
              <span>Desconto</span>
              <span className="tabular-nums">-{formatCurrency(comanda.discount)}</span>
            </div>
          ) : null}
          {(comanda.serviceFeeAmt ?? 0) > 0 ? (
            <div className="flex justify-between" style={{ color: theme.textSecondary }}>
              <span>Taxa de serviço{comanda.serviceFeePct ? ` (${comanda.serviceFeePct}%)` : ''}</span>
              <span className="tabular-nums">+{formatCurrency(comanda.serviceFeeAmt)}</span>
            </div>
          ) : null}
          <div className="flex justify-between font-bold text-base pt-1" style={{ color: theme.textPrimary }}>
            <span>Total</span>
            <span className="tabular-nums">{formatCurrency(comanda.total)}</span>
          </div>
        </div>
      </section>

      <div className="space-y-2">
        {!billRequested ? (
          <button
            type="button"
            disabled={requestingBill}
            onClick={onRequestBill}
            className="w-full py-4 rounded-2xl font-bold text-white shadow-lg flex items-center justify-center gap-2 disabled:opacity-70"
            style={{ backgroundColor: theme.accentColor }}
          >
            {requestingBill ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <BellRing className="h-5 w-5" />
            )}
            Pedir a conta
          </button>
        ) : (
          <p className="text-center text-xs px-4" style={{ color: theme.textSecondary }}>
            O garçom pode trazer a conta impressa com todo o consumo. Pagamento na mesa com a equipe.
          </p>
        )}
        <button
          type="button"
          onClick={onGoMenu}
          className="w-full py-3 rounded-2xl font-semibold border"
          style={{
            borderColor: theme.cardBorder,
            color: theme.textPrimary,
            backgroundColor: theme.surfaceMuted,
          }}
        >
          Adicionar mais itens
        </button>
      </div>
    </div>
  )
}

function ReceiptIcon({ theme }: { theme: PublicMenuTheme }) {
  return (
    <div
      className="mx-auto h-16 w-16 rounded-2xl flex items-center justify-center"
      style={{ backgroundColor: theme.surfaceMuted }}
    >
      <BellRing className="h-8 w-8" style={{ color: theme.accentColor }} />
    </div>
  )
}
