'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { OrderStatus } from '@prisma/client'
import {
  Bike,
  ChefHat,
  CheckCircle,
  Clock,
  ClipboardList,
  Package,
  ShoppingBag,
  Store,
  UtensilsCrossed,
} from 'lucide-react'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { usePanelAttentionOrderHighlight } from '@/hooks/usePanelAttentionOrderHighlight'
import {
  PANEL_ATTENTION_MESA_EVENT,
  type PanelAttentionMesaEventDetail,
} from '@/lib/tenant/panel-attention-events'
import { humanMesaQrAttentionMessage } from '@/lib/presencial/mesa-qr-attention'
import {
  shouldTriggerPrintOnSendToProductionResolved,
} from '@/lib/print/order-print-target'
import { printOrder, printOrderForProduction } from '@/lib/utils/print'
import { PdvOrderCard, type PdvOrderCardDetail } from '@/components/tenant/PdvOrderCard'
import {
  PdvIfoodCancelDialog,
  type IfoodCancelReasonOption,
} from '@/components/tenant/PdvIfoodCancelDialog'
import { PdvSalaoSection } from '@/components/tenant/PdvSalaoSection'
import type { SalaoSnapshot } from '@/lib/presencial/types'
import { getPdvAdvanceStatus } from '@/lib/workflows/order-status-flow'
import {
  getPartyScheduledAdvanceStatus,
  isPartyScheduledOrderRecord,
  partyScheduledAdvanceTitle,
} from '@/lib/salgateria/party-scheduled-order'
import { SalaoBillRequestAutoPrint } from '@/components/salao/SalaoBillRequestAutoPrint'
import { useTenantPrintPrefs } from '@/contexts/TenantPrintPrefsContext'
import { orderUrgencyLevel, orderUrgencyLevelForScheduled, resolveOrderSlaMinutes, type OrderSlaConfig } from '@/lib/orders/order-sla'

type ActiveOrder = {
  id: string
  orderNumber: string
  status: OrderStatus
  type: 'DELIVERY' | 'PICKUP' | 'DINE_IN'
  total: number
  customerName: string | null
  customerPhone: string | null
  createdAt: string
  deliveryDriverName: string | null
  itemsCount: number
  paymentMethod: string | null
  paymentStatus: string | null
  cardCheckoutMode: string | null
  partialPaymentEnabled?: boolean | null
  upfrontPaidAmount?: number | null
  remainingDueAmount?: number | null
  deliveryAddress?: string | null
  deliveryCity?: string | null
  orderSource?: string | null
  scheduledFor?: string | null
  commercialType?: string | null
  partyUnits?: number | null
}

type OrderDetailItem = {
  id: string
  quantity: number
  unitPrice?: number
  totalPrice: number
  notes?: string | null
  product?: { id: string; name: string } | null
  variants?: { name: string; price?: number }[]
  extras?: { name: string; price?: number }[]
}

type OrderDetail = PdvOrderCardDetail & {
  id?: string
  internalNotes?: string | null
  deliveryZipCode?: string | null
  user?: { name?: string | null; phone?: string | null; email?: string | null } | null
  items?: OrderDetailItem[]
}

type Props = {
  tenantId: string
  tenantSlug?: string
  businessType: string | null
  orderSlaConfig: OrderSlaConfig
  pickupOrders: ActiveOrder[]
  deliveryOrders: ActiveOrder[]
  salaoSnapshot: SalaoSnapshot | null
  presencialEnabled: boolean
  presencialEnviarCozinha?: boolean
  presencialBarEnabled?: boolean
  presencialImprimirComanda?: boolean
  searchQuery?: string
  onEditOrder?: (orderId: string) => void
  initialTab?: 'pickup' | 'delivery' | 'mesas'
  initialOpenNewBalcao?: boolean
}

function orderMatchesSearch(order: ActiveOrder, searchQuery: string): boolean {
  const q = searchQuery.trim().toLowerCase()
  if (!q) return true
  const digits = q.replace(/\D/g, '')
  const hay = [order.orderNumber, order.customerName, order.customerPhone, order.id]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  if (hay.includes(q)) return true
  if (digits.length >= 3) {
    const phone = String(order.customerPhone || '').replace(/\D/g, '')
    if (phone.includes(digits)) return true
  }
  return false
}

type PdvTab = 'pickup' | 'delivery' | 'scheduled' | 'mesas'

function isPartyScheduledOrder(order: ActiveOrder): boolean {
  return isPartyScheduledOrderRecord(order)
}

function advanceIconForNext(next: OrderStatus | null) {
  if (!next) return CheckCircle
  switch (next) {
    case OrderStatus.CONFIRMED:
      return ClipboardList
    case OrderStatus.PREPARING:
      return ChefHat
    case OrderStatus.READY:
      return Package
    case OrderStatus.OUT_FOR_DELIVERY:
      return Bike
    case OrderStatus.DELIVERED:
      return CheckCircle
    default:
      return ChefHat
  }
}

function advanceTitle(next: OrderStatus | null, orderType: ActiveOrder['type']): string {
  if (!next) return 'Avançar status'
  switch (next) {
    case OrderStatus.CONFIRMED:
      return 'Confirmar pedido'
    case OrderStatus.PREPARING:
      return 'Enviar para produção'
    case OrderStatus.READY:
      return orderType === 'DELIVERY' ? 'Marcar pronto' : 'Aguardando retirada'
    case OrderStatus.OUT_FOR_DELIVERY:
      return 'Saiu para entrega'
    case OrderStatus.DELIVERED:
      return orderType === 'DELIVERY' ? 'Marcar entregue' : 'Marcar retirado'
    default:
      return 'Avançar status'
  }
}

type PdvKanbanShellKey = 'analise' | 'producao' | 'retirada' | 'entrega'

/** Cabeçalho compacto estilo Brendi (pastel + texto da cor da etapa). Dark: pastéis mais claros e “flat”. */
const PDV_BRENDI_HEADER: Record<PdvKanbanShellKey, string> = {
  analise:
    'border border-blue-200/90 bg-blue-50 text-blue-950 shadow-sm dark:border-blue-400/35 dark:bg-blue-400/[0.14] dark:text-blue-50',
  producao:
    'border border-amber-200/90 bg-amber-50 text-amber-950 shadow-sm dark:border-amber-400/35 dark:bg-amber-400/[0.14] dark:text-amber-50',
  retirada:
    'border border-emerald-200/90 bg-emerald-50 text-emerald-950 shadow-sm dark:border-emerald-400/35 dark:bg-emerald-400/[0.14] dark:text-emerald-50',
  entrega:
    'border border-sky-200/90 bg-sky-50 text-sky-950 shadow-sm dark:border-sky-400/35 dark:bg-sky-400/[0.14] dark:text-sky-50',
}

const PDV_BRENDI_COUNT: Record<PdvKanbanShellKey, string> = {
  analise: 'bg-blue-600 text-white shadow-sm dark:bg-blue-500/90 dark:text-white dark:shadow-blue-950/40',
  producao: 'bg-amber-600 text-white shadow-sm dark:bg-amber-500/90 dark:text-white dark:shadow-amber-950/40',
  retirada: 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500/90 dark:text-white dark:shadow-emerald-950/40',
  entrega: 'bg-sky-600 text-white shadow-sm dark:bg-sky-500/90 dark:text-white dark:shadow-sky-950/40',
}

function pdvBrendiHeaderClass(columnId: string): string {
  const key = columnId as PdvKanbanShellKey
  return PDV_BRENDI_HEADER[key] ?? PDV_BRENDI_HEADER.analise
}

function pdvBrendiCountClass(columnId: string): string {
  const key = columnId as PdvKanbanShellKey
  return PDV_BRENDI_COUNT[key] ?? PDV_BRENDI_COUNT.analise
}

export function PdvOrdersBoardClient({
  tenantId,
  tenantSlug = '',
  businessType,
  orderSlaConfig,
  pickupOrders,
  deliveryOrders,
  salaoSnapshot,
  presencialEnabled,
  presencialEnviarCozinha = false,
  presencialBarEnabled = false,
  presencialImprimirComanda = false,
  searchQuery = '',
  onEditOrder,
  initialTab,
  initialOpenNewBalcao = false,
}: Props) {
  const isSalgateria = businessType === 'SALGATERIA'
  const slaConfig = orderSlaConfig
  const orderUrgency = useCallback(
    (order: ActiveOrder) => {
      if (isPartyScheduledOrder(order) && order.scheduledFor) {
        const sla = resolveOrderSlaMinutes(order.type, slaConfig)
        return orderUrgencyLevelForScheduled(order.scheduledFor, {
          warningMinutesBefore: Math.max(1, Math.floor(sla / 2)),
        })
      }
      return orderUrgencyLevel(order.createdAt, resolveOrderSlaMinutes(order.type, slaConfig))
    },
    [slaConfig]
  )
  const printPrefs = useTenantPrintPrefs()
  const { highlightClass } = usePanelAttentionOrderHighlight()
  const [pickupState, setPickupState] = useState<ActiveOrder[]>(pickupOrders)
  const [deliveryState, setDeliveryState] = useState<ActiveOrder[]>(deliveryOrders)
  // useRef instead of state: prevents re-renders and avoids blocking the UI
  // while the PATCH is in-flight. Double-clicks are silently ignored via the Set.
  const patchingRef = useRef<Set<string>>(new Set())
  const [cancelBusyId, setCancelBusyId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<PdvTab>(
    initialTab === 'mesas' || initialTab === 'delivery' ? initialTab : 'pickup'
  )
  const [detailsByOrderId, setDetailsByOrderId] = useState<Record<string, OrderDetail>>({})
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null)
  const [pickupOrderedIds, setPickupOrderedIds] = useState<string[]>(pickupOrders.map((o) => o.id))
  const [deliveryOrderedIds, setDeliveryOrderedIds] = useState<string[]>(deliveryOrders.map((o) => o.id))
  const [scheduledOrderedIds, setScheduledOrderedIds] = useState<string[]>(
    [...pickupOrders, ...deliveryOrders].filter(isPartyScheduledOrder).map((o) => o.id)
  )
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null)
  const [reprintingOrderId, setReprintingOrderId] = useState<string | null>(null)
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null)
  const [ifoodCancelDialog, setIfoodCancelDialog] = useState<{
    order: ActiveOrder
    loading: boolean
    reasons: IfoodCancelReasonOption[]
    selectedCode: string
    submitting: boolean
  } | null>(null)
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(() => new Set())
  const [tabAlert, setTabAlert] = useState<Record<PdvTab, boolean>>({
    pickup: false,
    delivery: false,
    scheduled: false,
    mesas: false,
  })
  const knownPickupIdsRef = useRef<Set<string>>(
    new Set(pickupOrders.filter((o) => !isPartyScheduledOrder(o)).map((o) => o.id))
  )
  const knownDeliveryIdsRef = useRef<Set<string>>(
    new Set(deliveryOrders.filter((o) => !isPartyScheduledOrder(o)).map((o) => o.id))
  )
  const knownScheduledIdsRef = useRef<Set<string>>(
    new Set([...pickupOrders, ...deliveryOrders].filter(isPartyScheduledOrder).map((o) => o.id))
  )
  const salaoOpenComandaIds = useMemo(() => {
    if (!salaoSnapshot) return []
    return [
      ...salaoSnapshot.mesas.filter((m) => m.openComanda).map((m) => m.openComanda!.id),
      ...salaoSnapshot.balcaoComandas.map((c) => c.id),
    ]
  }, [salaoSnapshot])
  const knownMesaIdsRef = useRef<Set<string>>(new Set(salaoOpenComandaIds))

  const mergeTicketOrder = useCallback((savedIds: string[], orders: ActiveOrder[]) => {
    const currentIds = orders.map((o) => o.id)
    const existing = savedIds.filter((id) => currentIds.includes(id))
    const incoming = currentIds.filter((id) => !existing.includes(id))
    return [...existing, ...incoming]
  }, [])

  const refreshBoard = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/orders?tenantId=${tenantId}&statuses=PENDING,CONFIRMED,PREPARING,READY,OUT_FOR_DELIVERY&full=1&page=1&limit=120`,
        { cache: 'no-store' }
      )
      if (!res.ok) return
      const data = await res.json()
      const orders = (data.orders || []) as any[]
      const mapped: ActiveOrder[] = orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        type: order.type,
        total: order.total,
        customerName: order.user?.name || order.customerName || null,
        customerPhone: order.customerPhone || null,
        createdAt: order.createdAt,
        deliveryDriverName: order.deliveryDriver?.name || null,
        itemsCount: Array.isArray(order.items)
          ? order.items.reduce((acc: number, item: any) => acc + Number(item.quantity || 0), 0)
          : 0,
        paymentMethod: order.paymentMethod ?? null,
        paymentStatus: order.paymentStatus ?? null,
        cardCheckoutMode: order.cardCheckoutMode ?? null,
        deliveryAddress: order.deliveryAddress ?? null,
        deliveryCity: order.deliveryCity ?? null,
        orderSource: order.orderSource ?? null,
        commercialType: order.commercialType ?? null,
        partyUnits: order.partyUnits ?? null,
        scheduledFor: order.scheduledFor
          ? typeof order.scheduledFor === 'string'
            ? order.scheduledFor
            : new Date(order.scheduledFor).toISOString()
          : null,
      }))
      const nextPickup = mapped.filter((o) => o.type === 'PICKUP')
      const nextDelivery = mapped.filter((o) => o.type === 'DELIVERY')
      const nextScheduled = mapped.filter(isPartyScheduledOrder)

      // Encomendas de festa (agendados) vivem apenas na aba "Agendados".
      // Mesmo sendo PICKUP/DELIVERY, não devem disparar alerta de Balcão/Delivery.
      const pickupIncoming = nextPickup
        .filter((o) => !isPartyScheduledOrder(o))
        .some((o) => !knownPickupIdsRef.current.has(o.id))
      const deliveryIncoming = nextDelivery
        .filter((o) => !isPartyScheduledOrder(o))
        .some((o) => !knownDeliveryIdsRef.current.has(o.id))
      const scheduledIncoming = nextScheduled.some((o) => !knownScheduledIdsRef.current.has(o.id))

      knownPickupIdsRef.current = new Set(
        nextPickup.filter((o) => !isPartyScheduledOrder(o)).map((o) => o.id)
      )
      knownDeliveryIdsRef.current = new Set(
        nextDelivery.filter((o) => !isPartyScheduledOrder(o)).map((o) => o.id)
      )
      knownScheduledIdsRef.current = new Set(nextScheduled.map((o) => o.id))

      setPickupState(nextPickup)
      setDeliveryState(nextDelivery)
      setPickupOrderedIds((prev) => mergeTicketOrder(prev, nextPickup))
      setDeliveryOrderedIds((prev) => mergeTicketOrder(prev, nextDelivery))
      setScheduledOrderedIds((prev) => mergeTicketOrder(prev, nextScheduled))
      if (pickupIncoming && activeTab !== 'pickup') {
        setTabAlert((prev) => ({ ...prev, pickup: true }))
      }
      if (deliveryIncoming && activeTab !== 'delivery') {
        setTabAlert((prev) => ({ ...prev, delivery: true }))
      }
      if (isSalgateria && scheduledIncoming && activeTab !== 'scheduled') {
        setTabAlert((prev) => ({ ...prev, scheduled: true }))
      }
    } catch {
      // best effort
    }
  }, [tenantId, mergeTicketOrder, activeTab, isSalgateria])

  useEffect(() => {
    const nextMesaIds = new Set(salaoOpenComandaIds)
    const hasIncomingMesa = [...nextMesaIds].some((id) => !knownMesaIdsRef.current.has(id))
    knownMesaIdsRef.current = nextMesaIds
    if (hasIncomingMesa && activeTab !== 'mesas') {
      setTabAlert((prev) => ({ ...prev, mesas: true }))
    }
  }, [salaoOpenComandaIds, activeTab])

  useEffect(() => {
    if (!presencialEnabled && activeTab === 'mesas') {
      setActiveTab(isSalgateria ? 'scheduled' : 'pickup')
    }
  }, [activeTab, presencialEnabled, isSalgateria])

  useEffect(() => {
    if (!isSalgateria && activeTab === 'scheduled') {
      setActiveTab('pickup')
    }
  }, [activeTab, isSalgateria])

  useEffect(() => {
    const onMesaQr = (e: Event) => {
      const detail = (e as CustomEvent<PanelAttentionMesaEventDetail>).detail
      if (activeTab !== 'mesas') {
        setTabAlert((prev) => ({ ...prev, mesas: true }))
      }
      if (detail?.mesaQr) {
        toast({
          title: `Pedido QR — ${detail.mesaQr.mesaName}`,
          description: humanMesaQrAttentionMessage(detail.mesaQr),
        })
      }
    }
    window.addEventListener(PANEL_ATTENTION_MESA_EVENT, onMesaQr)
    return () => window.removeEventListener(PANEL_ATTENTION_MESA_EVENT, onMesaQr)
  }, [activeTab])

  const loadOrderDetail = useCallback(
    async (orderId: string) => {
      if (detailsByOrderId[orderId]) return
      setLoadingDetailId(orderId)
      try {
        const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.order) {
          toast({ title: data.error || 'Não foi possível carregar detalhes do pedido', variant: 'destructive' })
          return
        }
        setDetailsByOrderId((prev) => ({
          ...prev,
          [orderId]: {
            ...(data.order as OrderDetail),
            ifoodDisplay: data.ifoodDisplay ?? null,
          },
        }))
      } catch {
        toast({ title: 'Erro ao carregar detalhes do pedido', variant: 'destructive' })
      } finally {
        setLoadingDetailId(null)
      }
    },
    [detailsByOrderId]
  )

  const toggleOrderExpand = useCallback(
    (orderId: string) => {
      setExpandedOrderIds((prev) => {
        const next = new Set(prev)
        if (next.has(orderId)) {
          next.delete(orderId)
        } else {
          next.add(orderId)
          void loadOrderDetail(orderId)
        }
        return next
      })
    },
    [loadOrderDetail]
  )

  const reorderByDrop = (
    targetOrderId: string,
    columnOrderIds: string[],
    setOrderIds: Dispatch<SetStateAction<string[]>>
  ) => {
    if (!draggedOrderId || draggedOrderId === targetOrderId) return
    if (!columnOrderIds.includes(draggedOrderId) || !columnOrderIds.includes(targetOrderId)) return
    setOrderIds((prev) => {
      const next = [...prev]
      const fromIndex = next.indexOf(draggedOrderId)
      const toIndex = next.indexOf(targetOrderId)
      if (fromIndex < 0 || toIndex < 0) return prev
      next.splice(fromIndex, 1)
      next.splice(toIndex, 0, draggedOrderId)
      return next
    })
    setDraggedOrderId(null)
  }

  const handleReprint = async (orderId: string, orderNumber: string) => {
    setReprintingOrderId(orderId)
    try {
      const mobileApp =
        printPrefs.printChannel === 'mobile'
          ? printPrefs.printDevices.find((d) => d.role === 'mobile')?.mobileApp === 'bluetooth_printer'
            ? 'bluetooth_printer'
            : 'rawbt'
          : null

      await printOrder(orderId, orderNumber, {
        printChannel: printPrefs.printChannel,
        mobileApp,
      })
      toast({ title: `Pedido #${orderNumber} enviado para impressão`, variant: 'success' })
    } catch {
      toast({ title: 'Erro ao reimprimir pedido', variant: 'destructive' })
    } finally {
      setReprintingOrderId(null)
    }
  }

  const handleCancelOrder = async (order: ActiveOrder) => {
    if (order.orderSource === 'IFOOD') {
      setConfirmCancelOrderId(null)
      setIfoodCancelDialog({
        order,
        loading: true,
        reasons: [],
        selectedCode: '',
        submitting: false,
      })
      try {
        const res = await fetch(`/api/orders/${order.id}/ifood-cancellation-reasons`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          toast({
            title: data.error || 'Erro ao carregar motivos de cancelamento iFood',
            variant: 'destructive',
          })
          setIfoodCancelDialog(null)
          return
        }
        const reasons = (data.reasons ?? []) as IfoodCancelReasonOption[]
        setIfoodCancelDialog({
          order,
          loading: false,
          reasons,
          selectedCode: reasons[0]?.code ?? '',
          submitting: false,
        })
      } catch {
        toast({ title: 'Erro de rede ao carregar motivos iFood', variant: 'destructive' })
        setIfoodCancelDialog(null)
      }
      return
    }

    if (confirmCancelOrderId !== order.id) {
      setConfirmCancelOrderId(order.id)
      return
    }
    const confirmed = window.confirm(`Confirmar cancelamento do pedido #${order.orderNumber}?`)
    if (!confirmed) return
    const previousPickup = pickupState
    const previousDelivery = deliveryState
    setPickupState((prev) => prev.filter((o) => o.id !== order.id))
    setDeliveryState((prev) => prev.filter((o) => o.id !== order.id))
    const result = await patchStatusBlocking(order.id, OrderStatus.CANCELLED)
    if (!result.ok) {
      setPickupState(previousPickup)
      setDeliveryState(previousDelivery)
      return
    }
    const mpRef = result.mercadoPagoRefund as
      | { attempted?: boolean; ok?: boolean; error?: string }
      | undefined
    const ifoodCancel = result.ifoodCancellation
    const descriptionParts = [
      ifoodCancel?.message,
      mpRef?.attempted
        ? mpRef.ok
          ? 'Estorno no Mercado Pago processado; o valor volta conforme regras do banco/emissor.'
          : mpRef.error || 'Não foi possível concluir o estorno no Mercado Pago.'
        : undefined,
    ].filter(Boolean)
    toast({
      title: `Pedido #${order.orderNumber} cancelado`,
      description: descriptionParts.length ? descriptionParts.join(' ') : undefined,
      variant:
        (mpRef?.attempted && !mpRef.ok) || ifoodCancel?.ok === false ? 'destructive' : 'success',
    })
    setConfirmCancelOrderId(null)
    void refreshBoard()
  }

  const confirmIfoodCancel = async () => {
    if (!ifoodCancelDialog?.selectedCode) return
    const { order } = ifoodCancelDialog
    setIfoodCancelDialog((prev) => (prev ? { ...prev, submitting: true } : prev))
    const previousPickup = pickupState
    const previousDelivery = deliveryState
    setPickupState((prev) => prev.filter((o) => o.id !== order.id))
    setDeliveryState((prev) => prev.filter((o) => o.id !== order.id))
    const result = await patchStatusBlocking(order.id, OrderStatus.CANCELLED, {
      ifoodCancellationCode: ifoodCancelDialog.selectedCode,
    })
    if (!result.ok) {
      setPickupState(previousPickup)
      setDeliveryState(previousDelivery)
      setIfoodCancelDialog((prev) => (prev ? { ...prev, submitting: false } : prev))
      return
    }
    const ifoodCancel = result.ifoodCancellation
    toast({
      title: `Pedido iFood #${order.orderNumber} cancelado`,
      description:
        ifoodCancel?.message ||
        (ifoodCancel?.ok === false
          ? 'Cancelado no painel, mas houve falha ao notificar o iFood.'
          : 'Cancelamento enviado ao iFood.'),
      variant: ifoodCancel?.ok === false ? 'destructive' : 'success',
    })
    setIfoodCancelDialog(null)
    void refreshBoard()
  }

  useRealtimeOrders(
    () => void refreshBoard(),
    () => void refreshBoard()
  )

  useEffect(() => {
    const id = window.setInterval(() => void refreshBoard(), 3500)
    return () => window.clearInterval(id)
  }, [refreshBoard])

  // Used only for cancel (which needs a blocking confirmation flow)
  const patchStatusBlocking = async (
    orderId: string,
    status: OrderStatus,
    options?: { ifoodCancellationCode?: string }
  ) => {
    setCancelBusyId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          ...(options?.ifoodCancellationCode
            ? { ifoodCancellationCode: options.ifoodCancellationCode }
            : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Erro ao atualizar status', variant: 'destructive' })
        return { ok: false as const }
      }
      return {
        ok: true as const,
        mercadoPagoRefund: data.mercadoPagoRefund,
        ifoodCancellation: data.ifoodCancellation as
          | { ok?: boolean; message?: string }
          | undefined,
      }
    } catch {
      toast({ title: 'Erro de rede ao atualizar status', variant: 'destructive' })
      return { ok: false as const }
    } finally {
      setCancelBusyId(null)
    }
  }

  // Fire-and-forget: optimistic UI, API runs in background, rollback only on error
  const patchStatusOptimistic = async (
    orderId: string,
    status: OrderStatus,
    rollback: () => void
  ) => {
    if (patchingRef.current.has(orderId)) return
    patchingRef.current.add(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        rollback()
        toast({ title: data.error || 'Erro ao atualizar status', variant: 'destructive' })
      }
    } catch {
      rollback()
      toast({ title: 'Erro de rede ao atualizar status', variant: 'destructive' })
    } finally {
      patchingRef.current.delete(orderId)
      void refreshBoard()
    }
  }

  const moveDelivery = (order: ActiveOrder) => {
    const next = getPdvAdvanceStatus(
      { status: order.status, type: order.type },
      businessType
    )
    if (!next) return
    if (patchingRef.current.has(order.id)) return

    const shouldAutoPrint =
      next === OrderStatus.PREPARING && shouldTriggerPrintOnSendToProductionResolved(printPrefs)

    // 1. Optimistic update — immediate, no waiting
    const previous = deliveryState
    setDeliveryState((prev) =>
      prev
        .map((o) => (o.id === order.id ? { ...o, status: next } : o))
        .filter((o) => o.status !== OrderStatus.DELIVERED)
    )

    // 2. Toasts and print fire immediately (no need to wait for API)
    if (next === OrderStatus.DELIVERED) {
      toast({ title: `Pedido #${order.orderNumber} entregue`, variant: 'success' })
    }
    if (shouldAutoPrint) {
      void printOrderForProduction(order.id, order.orderNumber, printPrefs).then((ok) => {
        toast({
          title: ok
            ? `Pedido #${order.orderNumber} enviado para produção e impressão`
            : `Pedido #${order.orderNumber} em produção (impressão pendente no dispositivo)`,
          variant: ok ? 'success' : 'default',
        })
      })
    }

    // 3. API call in background — rollback only if it fails
    void patchStatusOptimistic(order.id, next, () => setDeliveryState(previous))
  }

  const movePickup = (order: ActiveOrder) => {
    const next = getPdvAdvanceStatus(
      { status: order.status, type: order.type },
      businessType
    )
    if (!next) return
    if (patchingRef.current.has(order.id)) return

    const shouldAutoPrint =
      next === OrderStatus.PREPARING && shouldTriggerPrintOnSendToProductionResolved(printPrefs)

    // 1. Optimistic update — immediate, no waiting
    const previous = pickupState
    setPickupState((prev) =>
      prev
        .map((o) => (o.id === order.id ? { ...o, status: next } : o))
        .filter((o) => o.status !== OrderStatus.DELIVERED)
    )

    // 2. Toasts and print fire immediately (no need to wait for API)
    if (next === OrderStatus.DELIVERED) {
      toast({ title: `Pedido #${order.orderNumber} retirado`, variant: 'success' })
    }
    if (shouldAutoPrint) {
      void printOrderForProduction(order.id, order.orderNumber, printPrefs).then((ok) => {
        toast({
          title: ok
            ? `Pedido #${order.orderNumber} enviado para produção e impressão`
            : `Pedido #${order.orderNumber} em produção (impressão pendente no dispositivo)`,
          variant: ok ? 'success' : 'default',
        })
      })
    }

    // 3. API call in background — rollback only if it fails
    void patchStatusOptimistic(order.id, next, () => setPickupState(previous))
  }

  const moveScheduledPartyOrder = (order: ActiveOrder) => {
    const next = getPartyScheduledAdvanceStatus({ status: order.status, type: order.type })
    if (!next) return
    if (patchingRef.current.has(order.id)) return

    const shouldAutoPrint =
      next === OrderStatus.PREPARING && shouldTriggerPrintOnSendToProductionResolved(printPrefs)

    const previousPickup = pickupState
    const previousDelivery = deliveryState
    const updateOrder = (prev: ActiveOrder[]) =>
      prev
        .map((o) => (o.id === order.id ? { ...o, status: next } : o))
        .filter((o) => o.status !== OrderStatus.DELIVERED)

    setPickupState(updateOrder)
    setDeliveryState(updateOrder)

    if (next === OrderStatus.DELIVERED) {
      toast({
        title:
          order.type === 'DELIVERY'
            ? `Pedido #${order.orderNumber} entregue`
            : `Pedido #${order.orderNumber} retirado`,
        variant: 'success',
      })
    }
    if (shouldAutoPrint) {
      void printOrderForProduction(order.id, order.orderNumber, printPrefs).then((ok) => {
        toast({
          title: ok
            ? `Pedido #${order.orderNumber} enviado para produção e impressão`
            : `Pedido #${order.orderNumber} em produção (impressão pendente no dispositivo)`,
          variant: ok ? 'success' : 'default',
        })
      })
    }

    void patchStatusOptimistic(order.id, next, () => {
      setPickupState(previousPickup)
      setDeliveryState(previousDelivery)
    })
  }

  const renderKanbanOrderCard = (
    order: ActiveOrder,
    columnOrderIds: string[],
    setOrderIds: Dispatch<SetStateAction<string[]>>,
    onAdvance: (order: ActiveOrder) => void,
    advanceOptions?: {
      resolveNext?: (order: ActiveOrder) => OrderStatus | null
      resolveTitle?: (next: OrderStatus | null, order: ActiveOrder) => string
    }
  ) => {
    const pdvNext =
      advanceOptions?.resolveNext?.(order) ??
      getPdvAdvanceStatus({ status: order.status, type: order.type }, businessType)
    const NextIcon = advanceIconForNext(pdvNext)
    const advLabel =
      advanceOptions?.resolveTitle?.(pdvNext, order) ?? advanceTitle(pdvNext, order.type)
    return (
      <PdvOrderCard
        key={order.id}
        order={order}
        expanded={expandedOrderIds.has(order.id)}
        onToggleExpand={() => toggleOrderExpand(order.id)}
        detail={detailsByOrderId[order.id]}
        loadingDetail={loadingDetailId === order.id}
        urgency={orderUrgency(order)}
        highlightClassName={highlightClass(order.id)}
        pdvNext={pdvNext}
        advanceLabel={advLabel}
        AdvanceIcon={NextIcon}
        onAdvance={() => onAdvance(order)}
        onReject={() => void handleCancelOrder(order)}
        onReprint={() => void handleReprint(order.id, order.orderNumber)}
        onEdit={onEditOrder ? () => onEditOrder(order.id) : undefined}
        reprinting={reprintingOrderId === order.id}
        cancelBusy={cancelBusyId === order.id}
        cancelConfirming={confirmCancelOrderId === order.id}
        draggable
        onDragStart={() => setDraggedOrderId(order.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => reorderByDrop(order.id, columnOrderIds, setOrderIds)}
      />
    )
  }

  const pickupColumns = useMemo(
    () => {
      const ordered = [...pickupState]
        .filter((o) => !isPartyScheduledOrder(o))
        .filter((o) => orderMatchesSearch(o, searchQuery))
        .sort((a, b) => pickupOrderedIds.indexOf(a.id) - pickupOrderedIds.indexOf(b.id))
      return [
        {
          id: 'analise',
          title: 'Em Análise',
          items: ordered.filter((o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.CONFIRMED),
        },
        {
          id: 'producao',
          title: 'Produção',
          items: ordered.filter((o) => o.status === OrderStatus.PREPARING),
        },
        {
          id: 'retirada',
          title: 'Aguardando Retirada',
          items: ordered.filter(
            (o) =>
              o.status === OrderStatus.READY ||
              ((o.type === 'PICKUP' || o.type === 'DINE_IN') && o.status === OrderStatus.OUT_FOR_DELIVERY)
          ),
        },
      ]
    },
    [pickupState, pickupOrderedIds, searchQuery]
  )

  const deliveryColumns = useMemo(
    () => {
      const ordered = [...deliveryState]
        .filter((o) => !isPartyScheduledOrder(o))
        .filter((o) => orderMatchesSearch(o, searchQuery))
        .sort((a, b) => deliveryOrderedIds.indexOf(a.id) - deliveryOrderedIds.indexOf(b.id))
      return [
        {
          id: 'analise',
          title: 'Em Análise',
          items: ordered.filter((o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.CONFIRMED),
        },
        {
          id: 'producao',
          title: 'Produção',
          items: ordered.filter((o) => o.status === OrderStatus.PREPARING || o.status === OrderStatus.READY),
        },
        {
          id: 'entrega',
          title: 'Saiu para Entrega',
          items: ordered.filter((o) => o.status === OrderStatus.OUT_FOR_DELIVERY),
        },
      ]
    },
    [deliveryState, deliveryOrderedIds, searchQuery]
  )

  const scheduledState = useMemo(
    () => [...pickupState, ...deliveryState].filter(isPartyScheduledOrder),
    [pickupState, deliveryState]
  )

  const scheduledColumns = useMemo(
    () => {
      const ordered = [...scheduledState]
        .filter((o) => orderMatchesSearch(o, searchQuery))
        .sort((a, b) => {
          const ia = scheduledOrderedIds.indexOf(a.id)
          const ib = scheduledOrderedIds.indexOf(b.id)
          if (ia !== ib) return ia - ib
          return String(a.scheduledFor || a.createdAt).localeCompare(String(b.scheduledFor || b.createdAt))
        })
      return [
        {
          id: 'analise',
          title: 'Recebido',
          items: ordered.filter((o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.CONFIRMED),
        },
        {
          id: 'producao',
          title: 'Produção',
          items: ordered.filter((o) => o.status === OrderStatus.PREPARING),
        },
        {
          id: 'retirada',
          title: 'Saiu p/ Entrega/Retirada',
          items: ordered.filter((o) =>
            o.type === 'DELIVERY'
              ? o.status === OrderStatus.OUT_FOR_DELIVERY
              : o.status === OrderStatus.READY
          ),
        },
      ]
    },
    [scheduledState, scheduledOrderedIds, searchQuery]
  )

  const tabs = useMemo(
    () => {
      const base: Array<{
        id: PdvTab
        label: string
        icon: typeof Store
        count: number
        disabled?: boolean
      }> = [
        {
          id: 'pickup',
          label: 'Balcão',
          icon: Store,
          count: pickupState.filter((o) => !isPartyScheduledOrder(o)).length,
        },
        {
          id: 'delivery',
          label: 'Delivery',
          icon: Bike,
          count: deliveryState.filter((o) => !isPartyScheduledOrder(o)).length,
        },
      ]
      if (isSalgateria) {
        base.push({
          id: 'scheduled',
          label: 'Agendados',
          icon: Clock,
          count: scheduledState.length,
        })
      }
      if (presencialEnabled) {
        base.push({
          id: 'mesas',
          label: 'Mesas',
          icon: UtensilsCrossed,
          count: salaoOpenComandaIds.length,
          disabled: false,
        })
      }
      return base
    },
    [
      pickupState,
      deliveryState,
      scheduledState.length,
      salaoOpenComandaIds.length,
      presencialEnabled,
      isSalgateria,
    ]
  )

  return (
    <div className="min-w-0 max-w-full space-y-3 sm:space-y-4">
      {presencialEnabled ? (
        <SalaoBillRequestAutoPrint enabled={presencialImprimirComanda} />
      ) : null}
      <div className="rounded-2xl border border-gray-200/80 bg-gradient-to-br from-gray-50/90 via-white to-white p-1.5 shadow-sm dark:border-gray-700/80 dark:from-gray-900 dark:via-gray-900 dark:to-gray-950/90">
        <div className="flex flex-col gap-2 max-lg:flex-row max-lg:gap-1 sm:flex-row sm:gap-1.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                type="button"
                disabled={Boolean('disabled' in tab && tab.disabled)}
                onClick={() => {
                  setActiveTab(tab.id)
                  setTabAlert((prev) => ({ ...prev, [tab.id]: false }))
                }}
                className={`flex min-h-[48px] min-w-0 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all max-lg:min-h-[44px] max-lg:flex-1 max-lg:flex-col max-lg:gap-0.5 max-lg:px-1.5 max-lg:py-2 max-lg:text-[11px] sm:min-h-0 sm:w-auto sm:flex-1 sm:flex-row sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm ${
                  active
                    ? 'border-blue-500/30 bg-blue-600 text-white shadow-md shadow-blue-600/25 ring-1 ring-blue-400/30'
                    : 'border-transparent bg-white/70 text-gray-700 shadow-sm hover:bg-white hover:shadow dark:bg-gray-800/80 dark:text-gray-200 dark:hover:bg-gray-800'
                } ${tabAlert[tab.id] && !active ? 'animate-pulse ring-2 ring-amber-400/80 ring-offset-2 ring-offset-white dark:ring-amber-500 dark:ring-offset-gray-900' : ''} ${'disabled' in tab && tab.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 max-lg:h-3.5 max-lg:w-3.5 sm:h-4 sm:w-4" />
                <span className="truncate leading-tight max-lg:max-w-[4.5rem]">{tab.label}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs tabular-nums max-lg:px-1.5 max-lg:text-[10px] ${
                    active ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-200'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === 'pickup' ? (
        <div className="flex min-w-0 flex-row gap-3 overflow-x-auto overscroll-x-contain px-0.5 pb-1 [-webkit-overflow-scrolling:touch] snap-x snap-mandatory xl:mx-auto xl:grid xl:max-w-6xl xl:grid-cols-3 xl:gap-3 xl:overflow-visible xl:px-0 xl:pb-0 xl:snap-none">
          {pickupColumns.map((column) => {
            const columnTotal = column.items.reduce((sum, o) => sum + o.total, 0)
            return (
            <div
              key={column.id}
              className="flex w-[min(16rem,calc(100vw-1.25rem))] shrink-0 snap-start flex-col gap-1.5 min-h-0 xl:w-auto xl:min-w-0"
            >
                <div className={`rounded-lg px-3 py-2 ${pdvBrendiHeaderClass(column.id)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 pr-1">
                      <h3 className="text-[13px] font-bold leading-tight">{column.title}</h3>
                      <p className="mt-0.5 text-[11px] font-medium tabular-nums opacity-90">{formatCurrency(columnTotal)}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums shadow-sm ${pdvBrendiCountClass(column.id)}`}
                    >
                      {column.items.length}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {column.items.map((order) =>
                    renderKanbanOrderCard(
                      order,
                      column.items.map((item) => item.id),
                      setPickupOrderedIds,
                      movePickup
                    )
                  )}
                </div>
            </div>
            )
          })}
        </div>
      ) : null}

      {activeTab === 'delivery' ? (
        <div className="flex min-w-0 flex-row gap-3 overflow-x-auto overscroll-x-contain px-0.5 pb-1 [-webkit-overflow-scrolling:touch] snap-x snap-mandatory xl:mx-auto xl:grid xl:max-w-6xl xl:grid-cols-3 xl:gap-3 xl:overflow-visible xl:px-0 xl:pb-0 xl:snap-none">
          {deliveryColumns.map((column) => {
            const columnTotal = column.items.reduce((sum, o) => sum + o.total, 0)
            return (
            <div
              key={column.id}
              className="flex w-[min(16rem,calc(100vw-1.25rem))] shrink-0 snap-start flex-col gap-1.5 min-h-0 xl:w-auto xl:min-w-0"
            >
                <div className={`rounded-lg px-3 py-2 ${pdvBrendiHeaderClass(column.id)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 pr-1">
                      <h3 className="text-[13px] font-bold leading-tight">{column.title}</h3>
                      <p className="mt-0.5 text-[11px] font-medium tabular-nums opacity-90">{formatCurrency(columnTotal)}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums shadow-sm ${pdvBrendiCountClass(column.id)}`}
                    >
                      {column.items.length}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {column.items.map((order) =>
                    renderKanbanOrderCard(
                      order,
                      column.items.map((item) => item.id),
                      setDeliveryOrderedIds,
                      moveDelivery
                    )
                  )}
                </div>
            </div>
            )
          })}
        </div>
      ) : null}

      {isSalgateria && activeTab === 'scheduled' ? (
        <div className="flex min-w-0 flex-row gap-3 overflow-x-auto overscroll-x-contain px-0.5 pb-1 [-webkit-overflow-scrolling:touch] snap-x snap-mandatory xl:mx-auto xl:grid xl:max-w-6xl xl:grid-cols-3 xl:gap-3 xl:overflow-visible xl:px-0 xl:pb-0 xl:snap-none">
          {scheduledColumns.map((column) => {
            const columnTotal = column.items.reduce((sum, o) => sum + o.total, 0)
            return (
              <div
                key={column.id}
                className="flex w-[min(16rem,calc(100vw-1.25rem))] shrink-0 snap-start flex-col gap-1.5 min-h-0 xl:w-auto xl:min-w-0"
              >
                <div className={`rounded-lg px-3 py-2 ${pdvBrendiHeaderClass(column.id)}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 pr-1">
                      <h3 className="text-[13px] font-bold leading-tight">{column.title}</h3>
                      <p className="mt-0.5 text-[11px] font-medium tabular-nums opacity-90">{formatCurrency(columnTotal)}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums shadow-sm ${pdvBrendiCountClass(column.id)}`}
                    >
                      {column.items.length}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  {column.items.map((order) =>
                    renderKanbanOrderCard(
                      order,
                      column.items.map((item) => item.id),
                      setScheduledOrderedIds,
                      moveScheduledPartyOrder,
                      {
                        resolveNext: (o) =>
                          getPartyScheduledAdvanceStatus({ status: o.status, type: o.type }),
                        resolveTitle: (next, o) => partyScheduledAdvanceTitle(next, o.type),
                      }
                    )
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      {activeTab === 'mesas' ? (
        <div>
          {!presencialEnabled ? (
            <div className="rounded-2xl border border-dashed border-amber-300/90 bg-amber-50/30 p-8 text-center text-sm text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/20 dark:text-amber-200">
              Mesas desativado. Ative em Configurações &gt; Atendimento salão.
            </div>
          ) : salaoSnapshot ? (
            <PdvSalaoSection
              initialSnapshot={salaoSnapshot}
              tenantSlug={tenantSlug}
              presencialEnviarCozinha={presencialEnviarCozinha}
              presencialBarEnabled={presencialBarEnabled}
              presencialImprimirComanda={presencialImprimirComanda}
              initialOpenNewBalcao={initialOpenNewBalcao}
              searchQuery={searchQuery}
              mesaHotkeysEnabled
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-300/90 bg-gray-50/40 p-8 text-center text-sm text-gray-600 dark:border-gray-600/60 dark:bg-gray-900/40 dark:text-gray-400">
              Salão indisponível.
            </div>
          )}
        </div>
      ) : null}

      <div className="flex items-center gap-2 rounded-2xl border border-gray-200/70 bg-gradient-to-r from-slate-50/90 to-white px-3 py-3 text-[11px] text-gray-600 sm:px-4 sm:text-xs dark:border-gray-700/70 dark:from-gray-900 dark:to-gray-950 dark:text-gray-400">
        <ShoppingBag className="h-4 w-4 shrink-0 text-gray-400 dark:text-gray-500" />
        Fila ao vivo: balcão, delivery e comandas abertas no salão.
      </div>

      {ifoodCancelDialog ? (
        <PdvIfoodCancelDialog
          open
          orderNumber={ifoodCancelDialog.order.orderNumber}
          loading={ifoodCancelDialog.loading}
          reasons={ifoodCancelDialog.reasons}
          selectedCode={ifoodCancelDialog.selectedCode}
          onSelectedCodeChange={(code) =>
            setIfoodCancelDialog((prev) => (prev ? { ...prev, selectedCode: code } : prev))
          }
          submitting={ifoodCancelDialog.submitting}
          onConfirm={() => void confirmIfoodCancel()}
          onOpenChange={(open) => {
            if (!open && !ifoodCancelDialog.submitting) setIfoodCancelDialog(null)
          }}
        />
      ) : null}

    </div>
  )
}

