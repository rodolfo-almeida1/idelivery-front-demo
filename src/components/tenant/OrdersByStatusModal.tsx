'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { OrderStatus } from '@prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { Button } from '@/components/ui/button'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { usePanelAttentionOrderHighlight } from '@/hooks/usePanelAttentionOrderHighlight'
import { AssignDriverModal } from '@/components/tenant/AssignDriverModal'
import {
  Bike,
  X,
  ExternalLink,
  Loader2,
  CheckCircle,
  Package,
  Truck,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Clock,
  AlertTriangle,
  Printer,
} from 'lucide-react'
import { updateOrderStatus } from '@/server/actions/order'
import { toast } from '@/hooks/useToast'
import { printOrder, printOrderForProduction } from '@/lib/utils/print'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { shouldTriggerPrintOnSendToProductionResolved } from '@/lib/print/order-print-target'
import { useTenantSettings } from '@/hooks/useTenantSettings'
import {
  buildOrderSlaConfig,
  orderUrgencyLevel,
  resolveOrderSlaMinutes,
  type OrderUrgencyLevel,
} from '@/lib/orders/order-sla'

export type OrdersByStatusModalStatuses =
  | 'PENDING,CONFIRMED'
  | 'PREPARING,READY'
  | 'OUT_FOR_DELIVERY'

export interface OrderItemRow {
  id: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes?: string | null
  product?: { name: string } | null
  variants?: { name: string; price: number }[]
  extras?: { name: string; price: number }[]
}

interface OrderRow {
  id: string
  orderNumber: string
  status: OrderStatus
  total: number
  subtotal?: number
  deliveryFee?: number
  discount?: number
  createdAt: string
  type?: string
  customerName?: string | null
  customerPhone?: string | null
  user?: { name: string | null } | null
  deliveryDriver?: { id: string; name: string; phone: string; status: string } | null
  deliveryDriverId?: string | null
  items?: OrderItemRow[]
}

interface OrdersByStatusModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  statusesParam: string
  tenantId: string
  ordersPagePath: string
}

function mergeTicketOrder(savedIds: string[] | null | undefined, orders: OrderRow[]): string[] {
  const sorted = [...orders]
    .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
    .map((o) => o.id)
  if (!savedIds?.length) return sorted
  const set = new Set(orders.map((o) => o.id))
  const filtered = savedIds.filter((id) => set.has(id))
  const rest = sorted.filter((id) => !filtered.includes(id))
  return [...filtered, ...rest]
}

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

function urgencyStyles(level: OrderUrgencyLevel): string {
  switch (level) {
    case 'warning':
      return 'border-amber-400 dark:border-amber-500 ring-1 ring-amber-300/60 dark:ring-amber-600/40 shadow-amber-100/50 dark:shadow-none'
    case 'critical':
      return 'border-red-600 dark:border-red-500 ring-2 ring-red-500/40 dark:ring-red-600/50 shadow-lg shadow-red-900/20'
    default:
      return 'border-stone-300 dark:border-stone-600 shadow-md'
  }
}

/** Corrige total zerado no banco (ex.: pedido manual antigo) usando subtotal ou soma dos itens. */
function resolveDisplayTotal(order: OrderRow): { value: number; recalculated: boolean } {
  const items = order.items ?? []
  const itemsSum = items.reduce((s, i) => s + (Number(i.totalPrice) || 0), 0)
  const sub = Number(order.subtotal ?? 0)
  const fee = Number(order.deliveryFee ?? 0)
  const disc = Number(order.discount ?? 0)
  const headerTotal = Number(order.total ?? 0)
  const fromHeaderParts = sub + fee - disc

  const round2 = (n: number) => Math.round(n * 100) / 100

  if (headerTotal > 0.009) {
    return { value: round2(headerTotal), recalculated: false }
  }
  if (fromHeaderParts > 0.009) {
    return { value: round2(fromHeaderParts), recalculated: headerTotal <= 0.009 }
  }
  const fromItems = itemsSum + fee - disc
  if (fromItems > 0.009) {
    return { value: round2(fromItems), recalculated: true }
  }
  return { value: round2(headerTotal), recalculated: false }
}

/** Linha curta de preview (1º item + contagem). */
function orderItemsPreview(order: OrderRow): string {
  const items = order.items ?? []
  if (items.length === 0) return ''
  const first = items[0]?.product?.name?.trim() || 'Item'
  if (items.length === 1) return first
  return `${first} +${items.length - 1}`
}

/** Borda inferior estilo bilhete rasgado / perfurado (furos mostram o fundo do mural). */
function TicketBottomTear() {
  const n = 36
  return (
    <div
      className="relative w-full h-4 flex justify-between items-center px-0.5 mt-2.5 md:mt-0 md:-mt-0.5 pointer-events-none select-none shrink-0"
      aria-hidden
    >
      {Array.from({ length: n }).map((_, i) => (
        <span
          key={i}
          className="flex-1 max-w-[10px] min-w-[4px] h-2.5 rounded-full bg-[#e8e4dc] dark:bg-[#1a1814] border border-stone-400/45 dark:border-stone-600/60 mx-px"
        />
      ))}
    </div>
  )
}

function getStatusColor(status: OrderStatus) {
  switch (status) {
    case OrderStatus.PENDING:
    case OrderStatus.CONFIRMED:
      return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
    case OrderStatus.PREPARING:
    case OrderStatus.READY:
      return 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300'
    case OrderStatus.OUT_FOR_DELIVERY:
      return 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300'
    case OrderStatus.DELIVERED:
      return 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
    case OrderStatus.CANCELLED:
      return 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300'
    default:
      return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
  }
}

export function OrdersByStatusModal({
  isOpen,
  onClose,
  title,
  statusesParam,
  tenantId,
  ordersPagePath,
}: OrdersByStatusModalProps) {
  const printPrefs = useTenantPrintPrefs()
  const { highlightClass } = usePanelAttentionOrderHighlight()
  const { settings: tenantSettings } = useTenantSettings()
  const now = useNow(30000)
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
  const resolveUrgency = useCallback(
    (order: OrderRow) =>
      orderUrgencyLevel(
        order.createdAt,
        resolveOrderSlaMinutes(order.type, slaConfig),
        now
      ),
    [slaConfig, now]
  )
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [loading, setLoading] = useState(false)
  const [assigningDriver, setAssigningDriver] = useState<string | null>(null)
  /** Modal de entregador aberto a partir de “Saiu para entrega” (permite marcar sem entregador se vazio). */
  const [assignDriverAllowSkip, setAssignDriverAllowSkip] = useState(false)

  const closeDriverModal = () => {
    setAssigningDriver(null)
    setAssignDriverAllowSkip(false)
  }
  const [deliveringOrderId, setDeliveringOrderId] = useState<string | null>(null)
  const [preparingOrderId, setPreparingOrderId] = useState<string | null>(null)
  const [outForDeliveryOrderId, setOutForDeliveryOrderId] = useState<string | null>(null)
  const [readyOrderId, setReadyOrderId] = useState<string | null>(null)
  const [orderedIds, setOrderedIds] = useState<string[]>([])
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [reprintingOrderId, setReprintingOrderId] = useState<string | null>(null)

  const storageKey = useMemo(
    () => `vixe-dashboard-ticket-order:${tenantId}:${statusesParam}`,
    [tenantId, statusesParam]
  )

  const fetchOrders = useCallback(async (silent = false) => {
    if (!tenantId || !statusesParam) return
    if (!silent) setLoading(true)
    try {
      const res = await fetch(
        `/api/orders?tenantId=${tenantId}&statuses=${statusesParam}&full=1&page=1&limit=50`
      )
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
      }
    } catch (e) {
      console.error('Erro ao carregar pedidos:', e)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [tenantId, statusesParam])

  useEffect(() => {
    if (isOpen) {
      fetchOrders()
    }
  }, [isOpen, fetchOrders])

  useRealtimeOrders(
    () => {
      if (isOpen) fetchOrders()
    },
    () => {
      if (isOpen) fetchOrders()
    }
  )

  useEffect(() => {
    if (!orders.length) {
      setOrderedIds([])
      return
    }
    let saved: string[] | null = null
    try {
      const raw = typeof window !== 'undefined' ? sessionStorage.getItem(storageKey) : null
      saved = raw ? JSON.parse(raw) : null
    } catch {
      saved = null
    }
    setOrderedIds(mergeTicketOrder(saved, orders))
  }, [orders, storageKey])

  useEffect(() => {
    if (expandedOrderId && !orders.some((o) => o.id === expandedOrderId)) {
      setExpandedOrderId(null)
    }
  }, [orders, expandedOrderId])

  const resetToChronological = useCallback(() => {
    const sorted = [...orders]
      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
      .map((o) => o.id)
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(storageKey)
      }
    } catch {
      /* ignore */
    }
    setOrderedIds(sorted)
    toast({ title: 'Ordem restaurada pelo horário do pedido', variant: 'success' })
  }, [orders, storageKey])

  const orderedTickets = useMemo(() => {
    const map = new Map(orders.map((o) => [o.id, o]))
    const list = orderedIds.map((id) => map.get(id)).filter(Boolean) as OrderRow[]
    const seen = new Set(list.map((o) => o.id))
    for (const o of orders) {
      if (!seen.has(o.id)) list.push(o)
    }
    return list
  }, [orders, orderedIds])

  const moveInQueue = (orderId: string, direction: -1 | 1) => {
    setOrderedIds((prev) => {
      const idx = prev.indexOf(orderId)
      if (idx < 0) return prev
      const ni = idx + direction
      if (ni < 0 || ni >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(idx, 1)
      next.splice(ni, 0, item)
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(storageKey, JSON.stringify(next))
        }
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault()
    const src = e.dataTransfer.getData('text/plain') || draggedId
    if (!src || src === targetId) return
    setOrderedIds((prev) => {
      const next = [...prev]
      const si = next.indexOf(src)
      const ti = next.indexOf(targetId)
      if (si < 0 || ti < 0) return prev
      next.splice(si, 1)
      next.splice(ti, 0, src)
      try {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem(storageKey, JSON.stringify(next))
        }
      } catch {
        /* ignore */
      }
      return next
    })
    setDraggedId(null)
  }

  const handleDragEnd = () => setDraggedId(null)

  const handleDriverAssigned = () => {
    fetchOrders(true)
    closeDriverModal()
  }

  const handleReprintOrder = async (orderId: string, orderNumber: string) => {
    setReprintingOrderId(orderId)
    try {
      const mobileApp =
        printPrefs.printChannel === 'mobile'
          ? printPrefs.printDevices.find((d) => d.role === 'mobile')?.mobileApp === 'bluetooth_printer'
            ? 'bluetooth_printer'
            : 'rawbt'
          : null

      await printOrder(orderId, orderNumber, { printChannel: printPrefs.printChannel, mobileApp })
    } finally {
      setReprintingOrderId(null)
    }
  }

  const handleMarkDelivered = async (orderId: string) => {
    setDeliveringOrderId(orderId)
    try {
      const result = await updateOrderStatus(orderId, OrderStatus.DELIVERED, tenantId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao marcar como entregue', variant: 'destructive' })
        return
      }
      toast({ title: 'Pedido marcado como entregue', variant: 'success' })
      setOrders((prev) => prev.filter((order) => order.id !== orderId))
      fetchOrders(true)
    } catch {
      toast({ title: 'Erro ao marcar como entregue', variant: 'destructive' })
    } finally {
      setDeliveringOrderId(null)
    }
  }

  const handleSendToPreparing = async (orderId: string, orderNumber: string) => {
    const willPrint = shouldTriggerPrintOnSendToProductionResolved(printPrefs)
    setPreparingOrderId(orderId)
    try {
      const result = await updateOrderStatus(orderId, OrderStatus.PREPARING, tenantId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao enviar para produção', variant: 'destructive' })
        return
      }
      let printedOk = true
      if (willPrint) {
        printedOk = await printOrderForProduction(orderId, orderNumber, printPrefs)
      }
      toast({
        title: printedOk
          ? 'Pedido confirmado e enviado para produção'
          : 'Pedido enviado para produção (impressão pendente no dispositivo)',
        variant: printedOk ? 'success' : 'default',
      })
      setOrders((prev) => prev.filter((order) => order.id !== orderId))
      fetchOrders(true)
    } catch {
      toast({ title: 'Erro ao enviar para produção', variant: 'destructive' })
    } finally {
      setPreparingOrderId(null)
    }
  }

  const handleSendToOutForDelivery = async (orderId: string) => {
    setOutForDeliveryOrderId(orderId)
    try {
      const result = await updateOrderStatus(orderId, OrderStatus.OUT_FOR_DELIVERY, tenantId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao marcar saiu para entrega', variant: 'destructive' })
        return
      }
      toast({ title: 'Pedido marcado como saiu para entrega', variant: 'success' })
      setOrders((prev) => prev.filter((order) => order.id !== orderId))
      setExpandedOrderId(null)
      fetchOrders(true)
    } catch {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' })
    } finally {
      setOutForDeliveryOrderId(null)
    }
  }

  const handleMarkReady = async (orderId: string) => {
    setReadyOrderId(orderId)
    try {
      const result = await updateOrderStatus(orderId, OrderStatus.READY, tenantId)
      if (!result.success) {
        toast({ title: result.error || 'Erro ao marcar pedido como pronto', variant: 'destructive' })
        return
      }
      toast({ title: 'Pedido marcado como pronto para retirada', variant: 'success' })
      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? { ...order, status: OrderStatus.READY } : order))
      )
      fetchOrders(true)
    } catch {
      toast({ title: 'Erro ao atualizar status', variant: 'destructive' })
    } finally {
      setReadyOrderId(null)
    }
  }

  const busyFor = (orderId: string) =>
    deliveringOrderId === orderId ||
    preparingOrderId === orderId ||
    outForDeliveryOrderId === orderId ||
    readyOrderId === orderId

  const renderTicket = (order: OrderRow, index: number, layout: 'grid' | 'carousel') => {
    const expanded = expandedOrderId === order.id
    const urgency = resolveUrgency(order)
    const customer = order.user?.name || order.customerName || '—'
    const typeLabel =
      order.type === 'DELIVERY' ? 'Entrega' : order.type === 'PICKUP' ? 'Retirada' : 'Balcão'
    const { value: displayTotal, recalculated } = resolveDisplayTotal(order)
    const itemCount = order.items?.length ?? 0
    const preview = orderItemsPreview(order)
    const itemsSum = (order.items ?? []).reduce((s, i) => s + (Number(i.totalPrice) || 0), 0)
    const fee = Number(order.deliveryFee ?? 0)
    const disc = Number(order.discount ?? 0)
    const subtotalShown =
      Number(order.subtotal ?? 0) > 0.009 ? Number(order.subtotal) : itemsSum

    return (
      <div
        key={order.id}
        className={
          layout === 'carousel'
            ? 'snap-center shrink-0 w-[min(88vw,320px)]'
            : 'min-w-0'
        }
        onDragOver={layout === 'grid' ? handleDragOver : undefined}
        onDrop={layout === 'grid' ? (e) => handleDrop(e, order.id) : undefined}
      >
        <div
          className={`relative rounded-t-xl rounded-b-md border-2 bg-[#faf8f5] dark:bg-[#2c2a26] text-stone-900 dark:text-stone-100 transition-all ${urgencyStyles(urgency)} ${highlightClass(order.id)} ${
            draggedId === order.id ? 'opacity-60 scale-[0.98]' : ''
          } ${layout === 'carousel' && expanded ? 'overflow-visible' : 'overflow-hidden'} ${
            layout === 'carousel' ? 'flex flex-col min-h-0 h-auto md:h-full' : ''
          }`}
        >
          {/* Papel: traço tipo canhoto */}
          <div className="h-1 border-b border-dashed border-stone-400/70 dark:border-stone-500/60 mx-3 mt-2" aria-hidden />

          <div className="flex gap-0 flex-1 min-h-0">
            {layout === 'grid' && (
              <button
                type="button"
                draggable
                onDragStart={(e) => handleDragStart(e, order.id)}
                onDragEnd={handleDragEnd}
                className="hidden md:flex flex-col items-center justify-center px-2 py-3 rounded-none bg-stone-200/80 dark:bg-stone-700/50 text-stone-500 dark:text-stone-400 hover:bg-stone-300/80 dark:hover:bg-stone-600/50 cursor-grab active:cursor-grabbing border-r border-stone-300/80 dark:border-stone-600 shrink-0"
                title="Arraste para mudar só a ordem nesta tela"
                aria-label={`Arrastar pedido ${order.orderNumber} na fila visual`}
              >
                <GripVertical className="h-5 w-5" />
              </button>
            )}

            <button
              type="button"
              className="flex-1 text-left min-w-0 p-3"
              onClick={() => setExpandedOrderId((id) => (id === order.id ? null : order.id))}
              aria-expanded={expanded}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xl font-black tracking-tight text-stone-800 dark:text-stone-100 font-mono">
                    #{order.orderNumber}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${getStatusColor(
                        order.status as OrderStatus
                      )}`}
                    >
                      {ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
                    </span>
                    {urgency !== 'ok' && (
                      <span
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          urgency === 'critical'
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-500 text-stone-900'
                        }`}
                      >
                        {urgency === 'critical' ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {formatDistanceToNow(new Date(order.createdAt), {
                          addSuffix: true,
                          locale: ptBR,
                        })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(displayTotal)}
                  </div>
                  {recalculated && (
                    <div className="text-[9px] text-amber-700 dark:text-amber-400 font-medium leading-tight mt-0.5 max-w-[8rem] ml-auto">
                      Recalculado pelos itens
                    </div>
                  )}
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {typeLabel}
                  </div>
                </div>
              </div>

              <p className="text-sm font-medium text-stone-800 dark:text-stone-200 mt-2 truncate">{customer}</p>
              {preview ? (
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 line-clamp-2 leading-snug">{preview}</p>
              ) : itemCount === 0 ? (
                <p className="text-xs text-stone-400 dark:text-stone-500 mt-1 italic">
                  Abra o bilhete para ver itens e o total detalhado
                </p>
              ) : null}
              {itemCount > 0 && (
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                  {itemCount} {itemCount === 1 ? 'item' : 'itens'}
                </p>
              )}
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                {formatDateTime(order.createdAt)}
                {urgency === 'ok' && (
                  <span className="ml-1 opacity-80">
                    ·{' '}
                    {formatDistanceToNow(new Date(order.createdAt), {
                      addSuffix: true,
                      locale: ptBR,
                    })}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-stone-400 dark:text-stone-500 mt-2 hidden md:block">
                Clique para ver itens completos e mudar o status
              </p>
            </button>
          </div>

          <TicketBottomTear />

          {expanded && (
            <div
              className="px-3 pt-2 space-y-3 bg-[#f3efe8] dark:bg-[#262420] border-t border-stone-300/40 dark:border-stone-600/40 pb-6 md:pb-3 rounded-b-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-stone-600 dark:text-stone-400 mb-2">
                  Itens do pedido
                </h4>
                {itemCount === 0 ? (
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    Nenhum item retornado pela API. Abra o pedido para conferir.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {(order.items ?? []).map((it) => (
                      <li
                        key={it.id}
                        className="text-sm border-b border-dashed border-stone-300/70 dark:border-stone-600/50 pb-2 last:border-0 last:pb-0"
                      >
                        <div className="flex justify-between gap-2 font-medium text-stone-800 dark:text-stone-100">
                          <span className="min-w-0">
                            <span className="tabular-nums text-stone-600 dark:text-stone-400">{it.quantity}×</span>{' '}
                            <span className="break-words">{it.product?.name?.trim() || 'Produto'}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">{formatCurrency(it.totalPrice)}</span>
                        </div>
                        {(it.variants?.length || it.extras?.length) ? (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-snug">
                            {[
                              ...(it.variants ?? []).map((v) => v.name),
                              ...(it.extras ?? []).map((e) => e.name),
                            ].join(' · ')}
                          </p>
                        ) : null}
                        {it.notes?.trim() ? (
                          <p className="text-[11px] italic text-stone-600 dark:text-stone-300 mt-1">
                            Obs.: {it.notes.trim()}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg bg-stone-200/50 dark:bg-stone-800/50 px-3 py-2 text-sm space-y-1">
                <div className="flex justify-between text-stone-600 dark:text-stone-400">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(subtotalShown)}</span>
                </div>
                {fee > 0.009 ? (
                  <div className="flex justify-between text-stone-600 dark:text-stone-400">
                    <span>Taxa de entrega</span>
                    <span className="tabular-nums">{formatCurrency(fee)}</span>
                  </div>
                ) : null}
                {disc > 0.009 ? (
                  <div className="flex justify-between text-stone-600 dark:text-stone-400">
                    <span>Desconto</span>
                    <span className="tabular-nums">−{formatCurrency(disc)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between font-bold text-stone-900 dark:text-white pt-1 border-t border-stone-300/60 dark:border-stone-600/60">
                  <span>Total</span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(displayTotal)}
                  </span>
                </div>
                {recalculated ? (
                  <p className="text-[10px] text-amber-800 dark:text-amber-300/90 pt-1">
                    O total salvo no pedido estava zerado ou incompleto; o valor acima foi calculado a partir dos itens
                    e taxas.
                  </p>
                ) : null}
              </div>
              <div className="hidden md:flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={index <= 0}
                  onClick={() => moveInQueue(order.id, -1)}
                  className="dark:border-stone-600"
                >
                  <ChevronUp className="h-4 w-4 mr-1" />
                  Subir
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={index >= orderedTickets.length - 1}
                  onClick={() => moveInQueue(order.id, 1)}
                  className="dark:border-stone-600"
                >
                  <ChevronDown className="h-4 w-4 mr-1" />
                  Descer
                </Button>
              </div>

              <p className="text-[11px] text-stone-500 dark:text-stone-400 text-center md:text-left">
                As ações abaixo alteram o pedido de verdade no sistema.
              </p>

              <div className="flex flex-wrap gap-2 justify-stretch">
                {order.status === 'OUT_FOR_DELIVERY' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAssignDriverAllowSkip(false)
                      setAssigningDriver(order.id)
                    }}
                    disabled={busyFor(order.id)}
                    className="dark:border-stone-600 flex-1 min-w-[120px] justify-center max-md:!h-auto max-md:min-h-[48px] max-md:py-2.5 whitespace-normal text-xs leading-snug md:h-8 md:py-0 md:text-sm md:leading-normal"
                  >
                    <span className="flex flex-col items-center gap-1 md:flex-row md:gap-1">
                      <Bike className="h-4 w-4 shrink-0 md:h-3.5 md:w-3.5" />
                      <span className="text-center">
                        {order.deliveryDriver ? 'Trocar entregador' : 'Atribuir entregador'}
                      </span>
                    </span>
                  </Button>
                )}
                {(order.status === 'PENDING' || order.status === 'CONFIRMED') && (
                  <Button
                    size="sm"
                    onClick={() => handleSendToPreparing(order.id, order.orderNumber)}
                    disabled={busyFor(order.id)}
                    className="bg-blue-600 hover:bg-blue-700 text-white flex-1 min-w-[120px] justify-center px-2 max-md:!h-auto max-md:min-h-[48px] max-md:py-2.5 whitespace-normal text-xs leading-snug md:h-8 md:py-0 md:text-sm md:leading-normal"
                  >
                    {preparingOrderId === order.id ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span className="flex flex-col items-center gap-1.5 md:flex-row md:gap-1.5">
                        <Package className="h-4 w-4 shrink-0 md:h-3.5 md:w-3.5" />
                        <span className="text-center font-semibold">Ir para produção</span>
                      </span>
                    )}
                  </Button>
                )}
                {(order.status === 'PREPARING' || order.status === 'READY') &&
                  (order.type === 'DELIVERY' ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAssignDriverAllowSkip(true)
                        setAssigningDriver(order.id)
                      }}
                      disabled={busyFor(order.id)}
                      className="bg-purple-600 hover:bg-purple-700 text-white flex-1 min-w-[120px] justify-center px-2 max-md:!h-auto max-md:min-h-[48px] max-md:py-2.5 whitespace-normal text-xs leading-snug md:h-8 md:py-0 md:text-sm md:leading-normal"
                    >
                      <span className="flex flex-col items-center gap-1.5 md:flex-row md:gap-1.5">
                        <Truck className="h-4 w-4 shrink-0 md:h-3.5 md:w-3.5" />
                        <span className="text-center font-semibold">Saiu para entrega</span>
                      </span>
                    </Button>
                  ) : (
                    (order.status === 'PREPARING' || order.status === 'READY') && (
                      <Button
                        size="sm"
                        onClick={() =>
                          order.status === 'PREPARING'
                            ? handleMarkReady(order.id)
                            : handleMarkDelivered(order.id)
                        }
                        disabled={busyFor(order.id)}
                        className="bg-green-600 hover:bg-green-700 text-white flex-1 min-w-[120px] justify-center px-2 max-md:!h-auto max-md:min-h-[48px] max-md:py-2.5 whitespace-normal text-xs leading-snug md:h-8 md:py-0 md:text-sm md:leading-normal"
                      >
                        {(order.status === 'PREPARING' ? readyOrderId : deliveringOrderId) === order.id ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <span className="flex flex-col items-center gap-1.5 md:flex-row md:gap-1.5">
                            <CheckCircle className="h-4 w-4 shrink-0 md:h-3.5 md:w-3.5" />
                            <span className="text-center font-semibold">
                              {order.status === 'PREPARING' ? 'Marcar como pronto' : 'Marcar retirado'}
                            </span>
                          </span>
                        )}
                      </Button>
                    )
                  ))}
                {order.status === 'OUT_FOR_DELIVERY' && (
                  <Button
                    size="sm"
                    onClick={() => handleMarkDelivered(order.id)}
                    disabled={busyFor(order.id)}
                    className="bg-green-600 hover:bg-green-700 text-white flex-1 min-w-[120px] justify-center px-2 max-md:!h-auto max-md:min-h-[48px] max-md:py-2.5 whitespace-normal text-xs leading-snug md:h-8 md:py-0 md:text-sm md:leading-normal"
                  >
                    {deliveringOrderId === order.id ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span className="flex flex-col items-center gap-1.5 md:flex-row md:gap-1.5">
                        <CheckCircle className="h-4 w-4 shrink-0 md:h-3.5 md:w-3.5" />
                        <span className="text-center font-semibold">Marcar entregue</span>
                      </span>
                    )}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={reprintingOrderId === order.id}
                  onClick={() => handleReprintOrder(order.id, order.orderNumber)}
                  className="dark:border-stone-600 flex-1 min-w-[100px] min-h-[48px] md:min-h-8 max-md:py-2.5"
                >
                  {reprintingOrderId === order.id ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  ) : (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <Printer className="h-4 w-4 shrink-0" />
                      <span>Reimprimir</span>
                    </span>
                  )}
                </Button>
                <Link
                  href={`/orders/${order.id}`}
                  className="inline-flex flex-1 min-w-[100px] min-h-[48px] md:min-h-8 items-center justify-center px-3 py-2.5 md:py-1.5 bg-stone-700 dark:bg-stone-600 text-white rounded-md hover:bg-stone-800 dark:hover:bg-stone-500 text-xs md:text-sm font-medium"
                >
                  Ver pedido
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (!isOpen) return null

  const modalContent = (
    <div
      className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-stone-100 dark:bg-stone-950 rounded-2xl shadow-2xl w-full max-w-[min(1200px,calc(100vw-0.5rem))] max-h-[min(92vh,900px)] h-[min(92vh,900px)] flex flex-col border-2 border-stone-300 dark:border-stone-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="orders-by-status-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-stone-200 dark:border-stone-800 flex-shrink-0 bg-white/90 dark:bg-stone-900/90">
          <h2 id="orders-by-status-title" className="text-xl font-bold text-stone-900 dark:text-white">
            {title}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetToChronological}
              className="text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white underline-offset-2 hover:underline"
            >
              Ordenar por horário
            </button>
            <Link
              href={ordersPagePath}
              className="inline-flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver todos em Pedidos
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-stone-800"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2 flex-shrink-0 bg-amber-50/90 dark:bg-amber-950/30 border-b border-amber-200/80 dark:border-amber-900/50">
          <p className="md:hidden text-xs text-amber-950 dark:text-amber-100/90 leading-snug">
            <strong className="font-semibold">Toque no bilhete</strong> para ver itens e mudar o status (produção, saiu
            para entrega, entregue).
          </p>
          <p className="hidden md:block text-xs sm:text-sm text-amber-950 dark:text-amber-100/90 leading-snug">
            <strong className="font-semibold">Ordem na parede:</strong> arraste pelo ícone{' '}
            <GripVertical className="inline h-3.5 w-3.5 align-text-bottom opacity-70" /> ou use{' '}
            <strong>Subir / Descer</strong> no bilhete aberto — isso muda só a ordem nesta tela.{' '}
            <strong className="font-semibold">Clique no bilhete</strong> para abrir as ações que mudam o status de verdade
            (produção, saiu para entrega, entregue).
          </p>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden flex flex-col bg-[#e8e4dc] dark:bg-[#1a1814]">
          {loading ? (
            <div className="flex items-center justify-center py-16 flex-1">
              <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
            </div>
          ) : orders.length === 0 ? (
            <div className="flex items-center justify-center py-16 text-stone-500 dark:text-stone-400 flex-1">
              Nenhum pedido neste status.
            </div>
          ) : (
            <>
              {/* Desktop: grade de bilhetes + arrastar */}
              <div className="hidden md:flex flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-4">
                <div className="w-full grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 content-start auto-rows-min">
                  {orderedTickets.map((order, index) => renderTicket(order, index, 'grid'))}
                </div>
              </div>

              {/* Mobile: carrossel horizontal */}
              <div className="md:hidden flex-1 min-h-0 flex flex-col py-3">
                <p className="text-center text-[11px] text-stone-600 dark:text-stone-400 px-3 mb-2">
                  Deslize para o lado para ver os pedidos
                </p>
                <div className="flex-1 overflow-x-auto overflow-y-auto overscroll-x-contain px-3 pb-6 pt-1 snap-x snap-mandatory flex gap-3 items-start md:items-stretch">
                  {orderedTickets.map((order, index) => renderTicket(order, index, 'carousel'))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <>
      {typeof document !== 'undefined' && createPortal(modalContent, document.body)}

      {assigningDriver &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[110]">
            <AssignDriverModal
              orderId={assigningDriver}
              currentDriverId={
                orders.find((o) => o.id === assigningDriver)?.deliveryDriverId ?? null
              }
              onDriverAssigned={handleDriverAssigned}
              onClose={closeDriverModal}
              allowMarkOutWithoutDriver={assignDriverAllowSkip}
              title={assignDriverAllowSkip ? 'Saiu para entrega' : undefined}
              onMarkOutWithoutDriver={
                assignDriverAllowSkip
                  ? () => handleSendToOutForDelivery(assigningDriver)
                  : undefined
              }
            />
          </div>,
          document.body
        )}
    </>
  )
}
