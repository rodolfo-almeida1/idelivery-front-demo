'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { formatCurrency } from '@/lib/utils/format'
import { OrderStatus } from '@prisma/client'
import Link from 'next/link'
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ChefHat,
  Clock,
  Loader2,
} from 'lucide-react'
import { toast } from '@/hooks/useToast'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { playNewOrderArrivalAlert } from '@/lib/tenant/order-alert-audio'
import { formatStoredModifierLine } from '@/lib/orders/variant-display'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import {
  buildOrderSlaConfig,
  orderUrgencyLevel,
  resolveOrderSlaMinutes,
  type OrderSlaConfig,
} from '@/lib/orders/order-sla'
import {
  isPresencialPrepOrder,
  parsePresencialPrepStation,
} from '@/lib/presencial/presencial-prep-order'
import type { PanelAttentionPayload } from '@/hooks/useRealtimeOrders'

export interface KitchenOrder {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string | null
  total: number
  status: OrderStatus
  type: string
  salaoLabel?: string | null
  createdAt: string
  items: Array<{
    name: string
    quantity: number
    notes?: string | null
    variants?: Array<{ name: string; price?: number }>
    extras?: Array<{ name: string; price?: number }>
  }>
  priority?: number | null
}

export type KitchenStationInfo = {
  slug: string
  name: string
  color: string
  icon: string | null
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

function elapsedMinutes(createdAt: string, now: number) {
  return Math.floor((now - new Date(createdAt).getTime()) / 60000)
}

type KitchenUrgency = 'ok' | 'warn' | 'critical'

function kitchenUrgencyFromLevel(level: ReturnType<typeof orderUrgencyLevel>): KitchenUrgency {
  if (level === 'critical') return 'critical'
  if (level === 'warning') return 'warn'
  return 'ok'
}

function formatElapsedLabel(mins: number): string {
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

function TimerBadge({
  createdAt,
  now,
  slaMinutes,
  compact = false,
}: {
  createdAt: string
  now: number
  slaMinutes: number
  compact?: boolean
}) {
  const mins = elapsedMinutes(createdAt, now)
  const u = kitchenUrgencyFromLevel(orderUrgencyLevel(createdAt, slaMinutes, now))
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-bold tabular-nums shrink-0 ${
        compact ? 'px-1.5 py-0.5 rounded-md text-[10px]' : 'px-2 py-1 rounded-lg text-sm gap-1'
      } ${
        u === 'critical'
          ? 'bg-red-600 text-white animate-pulse'
          : u === 'warn'
            ? 'bg-amber-500 text-stone-900'
            : 'bg-stone-700 text-stone-200'
      }`}
    >
      <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {formatElapsedLabel(mins)}
    </span>
  )
}

function orderTypeLabel(type: string): { label: string; className: string } | null {
  switch (type) {
    case 'DELIVERY':
      return {
        label: 'Delivery',
        className: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
      }
    case 'PICKUP':
      return {
        label: 'Retirada',
        className: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
      }
    case 'DINE_IN':
    case 'TABLE':
      return {
        label: 'Mesa',
        className: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      }
    default:
      return null
  }
}

function orderItemsSummary(order: KitchenOrder): string {
  const totalQty = order.items.reduce((s, i) => s + i.quantity, 0)
  if (order.items.length === 0) return 'Sem itens'
  if (order.items.length === 1) {
    const i = order.items[0]
    return `${i.quantity}x ${i.name}`
  }
  const first = order.items[0]
  return `${totalQty} itens · ${first.quantity}x ${first.name}…`
}

function OrderCard({
  order,
  now,
  slaConfig,
  onMarkReady,
  marking,
  defaultExpanded = false,
}: {
  order: KitchenOrder
  now: number
  slaConfig: OrderSlaConfig
  onMarkReady: (id: string) => void
  marking: boolean
  defaultExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const isReady = order.status === OrderStatus.READY
  const slaMinutes = resolveOrderSlaMinutes(order.type, slaConfig)
  const u = kitchenUrgencyFromLevel(orderUrgencyLevel(order.createdAt, slaMinutes, now))
  const typeBadge = orderTypeLabel(order.type)
  const summary = orderItemsSummary(order)
  const hasNotes = order.items.some((i) => i.notes?.trim())

  const accentBar = isReady
    ? 'bg-emerald-500'
    : u === 'critical'
      ? 'bg-red-500'
      : u === 'warn'
        ? 'bg-amber-400'
        : 'bg-blue-500'

  const cardRing = isReady
    ? 'border-emerald-500/60'
    : u === 'critical'
      ? 'border-red-500/70'
      : u === 'warn'
        ? 'border-amber-400/60'
        : 'border-stone-600/80'

  return (
    <article
      className={`group relative rounded-lg border bg-stone-800/90 overflow-hidden transition-shadow hover:shadow-lg hover:shadow-black/20 ${cardRing} ${
        order.priority ? 'ring-1 ring-yellow-400/80' : ''
      } ${expanded ? 'shadow-md shadow-black/25' : ''}`}
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${accentBar}`} />

      <div className="flex items-stretch pl-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 min-w-0 text-left px-2.5 py-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 rounded-r-lg"
          aria-expanded={expanded}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-base font-black text-white tabular-nums shrink-0">
              #{order.orderNumber}
            </span>
            {order.salaoLabel ? (
              <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 bg-amber-500/25 text-amber-200 border-amber-500/40">
                {order.salaoLabel}
              </span>
            ) : typeBadge ? (
              <span
                className={`text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 ${typeBadge.className}`}
              >
                {typeBadge.label}
              </span>
            ) : null}
            <TimerBadge createdAt={order.createdAt} now={now} slaMinutes={slaMinutes} compact />
            <ChevronDown
              className={`ml-auto h-4 w-4 text-stone-500 shrink-0 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </div>
          <div className="mt-1 flex items-baseline gap-2 min-w-0">
            <span className="text-xs font-semibold text-stone-300 truncate shrink-0 max-w-[40%]">
              {order.customerName}
            </span>
            <span className="text-[11px] text-stone-500 truncate flex-1">{summary}</span>
          </div>
          {hasNotes && !expanded && (
            <span className="mt-1 inline-flex text-[10px] font-medium text-orange-400/90">
              Obs. no pedido
            </span>
          )}
        </button>

        {!isReady && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onMarkReady(order.id)
            }}
            disabled={marking}
            title="Marcar pronto"
            className="shrink-0 w-11 border-l border-stone-700/80 flex flex-col items-center justify-center gap-0.5 bg-emerald-600/90 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white transition-colors"
          >
            {marking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4 stroke-[3]" />
            )}
            <span className="text-[8px] font-bold uppercase leading-none">Ok</span>
          </button>
        )}
        {isReady && (
          <div className="shrink-0 w-11 border-l border-emerald-700/50 flex items-center justify-center bg-emerald-950/40 text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        )}
      </div>

      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-3 pb-3 pt-0 border-t border-stone-700/60">
            {order.customerPhone && (
              <p className="text-[11px] text-stone-500 mt-2">{order.customerPhone}</p>
            )}

            <ul className="mt-2 space-y-1.5">
              {order.items.map((item, idx) => (
                <li
                  key={idx}
                  className="text-xs rounded-md bg-stone-900/50 px-2 py-1.5 border border-stone-700/40"
                >
                  <p className="font-semibold text-stone-100">
                    <span className="text-emerald-400 tabular-nums">{item.quantity}×</span> {item.name}
                  </p>
                  {item.variants && item.variants.length > 0 && (
                    <p className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                      {item.variants.map((v) => formatStoredModifierLine(v.name, v.price)).join(' · ')}
                    </p>
                  )}
                  {item.extras && item.extras.length > 0 && (
                    <p className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                      + {item.extras.map((e) => formatStoredModifierLine(e.name, e.price)).join(' · ')}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-[11px] text-orange-400 mt-1 font-medium leading-snug">
                      {item.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-stone-500">Total</span>
              <span className="font-bold text-emerald-400">{formatCurrency(order.total)}</span>
            </div>

            {!isReady ? (
              <button
                type="button"
                onClick={() => onMarkReady(order.id)}
                disabled={marking}
                className="mt-2 w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                {marking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Marcar como pronto
              </button>
            ) : (
              <p className="mt-2 text-center text-[11px] font-semibold text-emerald-400/90 py-1.5 rounded-lg bg-emerald-950/50 border border-emerald-800/40">
                Aguardando retirada / entrega
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

type KitchenPanelProps = {
  stationSlug: string
  station?: KitchenStationInfo | null
}

/** Painel KDS fixo para uma estação de preparo (cozinha, bar, churrasqueira…). */
export function KitchenPanel({ stationSlug, station }: KitchenPanelProps) {
  const [orders, setOrders] = useState<KitchenOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [marking, setMarking] = useState<Set<string>>(new Set())
  const [clock, setClock] = useState('')
  const soundRef = useRef(soundEnabled)
  const prepStationRef = useRef(stationSlug)
  const loadOrdersRef = useRef<() => void>(() => {})
  const lastKitchenAlertAtRef = useRef(0)
  const now = useNow(1000)
  const { settings: tenantSettings } = useTenantSettings()
  const slaConfig = useMemo(
    () =>
      buildOrderSlaConfig({
        defaultEstimatedDeliveryMinutes: tenantSettings?.defaultEstimatedDeliveryMinutes,
        defaultEstimatedPickupMinutes: tenantSettings?.defaultEstimatedPickupMinutes,
      }),
    [
      tenantSettings?.defaultEstimatedDeliveryMinutes,
      tenantSettings?.defaultEstimatedPickupMinutes,
    ]
  )

  const stationName = station?.name ?? stationSlug
  const stationColor = station?.color ?? '#0ea5e9'
  const stationIcon = station?.icon

  useEffect(() => {
    soundRef.current = soundEnabled
  }, [soundEnabled])

  useEffect(() => {
    prepStationRef.current = stationSlug
  }, [stationSlug])

  useEffect(() => {
    const update = () =>
      setClock(
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      )
    update()
    const t = setInterval(update, 10000)
    return () => clearInterval(t)
  }, [])

  const playAlert = useCallback(async () => {
    const now = Date.now()
    if (now - lastKitchenAlertAtRef.current < 2500) return
    lastKitchenAlertAtRef.current = now
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      if (ctx.state === 'suspended') await ctx.resume()
      await playNewOrderArrivalAlert(ctx, 1)
    } catch { /* silencioso */ }
  }, [])

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch(`/api/kitchen/orders?filter=all&station=${stationSlug}`)
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
      }
    } catch { /* silencioso */ }
    finally { setLoading(false) }
  }, [stationSlug])

  useEffect(() => {
    loadOrdersRef.current = loadOrders
  }, [loadOrders])

  useEffect(() => {
    setLoading(true)
    void loadOrders()
    const t = setInterval(() => void loadOrders(), 5000)
    return () => clearInterval(t)
  }, [loadOrders])

  const prevPreparingCountRef = useRef(0)
  useEffect(() => {
    const preparing = orders.filter((o) => o.status === OrderStatus.PREPARING).length
    if (soundRef.current && preparing > prevPreparingCountRef.current) {
      void playAlert()
    }
    prevPreparingCountRef.current = preparing
  }, [orders, playAlert])

  useRealtimeOrders(
    (order) => {
      void loadOrdersRef.current()
      if (!soundRef.current) return
      if (isPresencialPrepOrder(order.externalOrderId)) {
        const parsed = parsePresencialPrepStation(order.externalOrderId)
        if (parsed === prepStationRef.current) void playAlert()
        return
      }
      if (order.status === OrderStatus.PREPARING) void playAlert()
    },
    () => {
      void loadOrdersRef.current()
    },
    (payload: PanelAttentionPayload) => {
      const playForKitchen = (payload.signals ?? []).some(
        (s) =>
          s.kind === 'new_order' ||
          s.kind === 'salao_staff_order' ||
          s.kind === 'mesa_self_order'
      )
      if (soundRef.current && playForKitchen) void playAlert()
    }
  )

  const handleMarkReady = async (orderId: string) => {
    if (marking.has(orderId)) return

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, status: OrderStatus.READY } : o
      )
    )
    setMarking((prev) => new Set(prev).add(orderId))

    try {
      const res = await fetch(`/api/kitchen/orders/${orderId}/mark-ready`, { method: 'PUT' })
      if (!res.ok) throw new Error()
      toast({ title: '✅ Pedido pronto!', description: 'PDV atualizado automaticamente.' })
    } catch {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: OrderStatus.PREPARING } : o
        )
      )
      toast({ title: 'Erro ao atualizar pedido', variant: 'destructive' })
    } finally {
      setMarking((prev) => {
        const s = new Set(prev)
        s.delete(orderId)
        return s
      })
    }
  }

  const preparing = orders
    .filter((o) => o.status === OrderStatus.PREPARING)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  const ready = orders
    .filter((o) => o.status === OrderStatus.READY)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-900 flex items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-400" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-950 flex flex-col">
      <header className="bg-stone-900 border-b border-stone-700 px-4 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <Link
            href="/kitchen"
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-800 transition-colors text-stone-400 hover:text-stone-200"
            title="Voltar aos painéis"
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="text-sm font-medium hidden sm:inline">Painéis</span>
          </Link>
          <div className="flex items-center gap-2">
            {stationIcon ? (
              <span className="text-2xl" aria-hidden>{stationIcon}</span>
            ) : (
              <ChefHat className="h-6 w-6 text-orange-400" />
            )}
            <span
              className="text-xl font-black text-white tracking-wide"
              style={{ color: stationColor }}
            >
              {stationName.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-blue-900/40 border border-blue-700/50 px-3 py-1.5 rounded-lg">
              <span className="text-blue-400 text-xs font-semibold uppercase tracking-wide">Preparo</span>
              <span className="text-white font-black text-lg tabular-nums">{preparing.length}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-emerald-900/40 border border-emerald-700/50 px-3 py-1.5 rounded-lg">
              <span className="text-emerald-400 text-xs font-semibold uppercase tracking-wide">Prontos</span>
              <span className="text-white font-black text-lg tabular-nums">{ready.length}</span>
            </div>
          </div>

          <span className="text-stone-400 font-mono text-lg tabular-nums hidden sm:block">{clock}</span>

          <button
            onClick={() => setSoundEnabled((v) => !v)}
            className={`p-2 rounded-lg transition-colors ${
              soundEnabled ? 'bg-blue-800/50 text-blue-300' : 'bg-stone-800 text-stone-500'
            }`}
            title={soundEnabled ? 'Desativar som' : 'Ativar som'}
          >
            {soundEnabled ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 flex flex-col border-r border-stone-800 min-w-0">
          <div className="px-4 py-3 bg-stone-900/80 border-b border-stone-700 flex-shrink-0 flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-blue-500 animate-pulse" />
            <span className="text-blue-300 font-bold text-sm uppercase tracking-wider">
              Em Preparo
            </span>
            {preparing.length > 0 && (
              <span className="ml-auto bg-blue-600 text-white text-xs font-black rounded-full h-6 w-6 flex items-center justify-center">
                {preparing.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-2">
            {preparing.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-16 text-stone-600">
                <ChefHat className="h-12 w-12 mb-3 opacity-30" />
                <p className="text-sm">Nenhum pedido em preparo</p>
              </div>
            ) : (
              preparing.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  slaConfig={slaConfig}
                  onMarkReady={handleMarkReady}
                  marking={marking.has(order.id)}
                />
              ))
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          <div className="px-4 py-3 bg-stone-900/80 border-b border-stone-700 flex-shrink-0 flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-emerald-500" />
            <span className="text-emerald-300 font-bold text-sm uppercase tracking-wider">
              Prontos
            </span>
            {ready.length > 0 && (
              <span className="ml-auto bg-emerald-600 text-white text-xs font-black rounded-full h-6 w-6 flex items-center justify-center">
                {ready.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-2">
            {ready.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-16 text-stone-600">
                <CheckCircle2 className="h-12 w-12 mb-3 opacity-30" />
                <p className="text-sm">Nenhum pedido pronto ainda</p>
              </div>
            ) : (
              ready.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  slaConfig={slaConfig}
                  onMarkReady={handleMarkReady}
                  marking={false}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
