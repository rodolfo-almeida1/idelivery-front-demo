'use client'

import Link from 'next/link'
import { format, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { LucideIcon } from 'lucide-react'
import {
  AlertTriangle,
  Bike,
  ChevronDown,
  ChevronUp,
  Clock,
  GripVertical,
  Loader2,
  MessageCircle,
  Pencil,
  Printer,
  Store,
} from 'lucide-react'
import { OrderStatus } from '@prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { OrderSourceBadge } from '@/components/tenant/OrderSourceBadge'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { resolveOrderItemDisplayName } from '@/lib/orders/order-item-display-name'
import { formatStoredModifierLine } from '@/lib/orders/variant-display'
import { pdvPaymentMethodShort, isOnlineCheckoutPayment } from '@/lib/constants/payment-method'
import { orderUrgencyBadgeLabel, type OrderUrgencyLevel } from '@/lib/orders/order-sla'
import type { IfoodOrderDisplayInfo } from '@/lib/ifood/ifood-order-display'

export type PdvOrderCardOrder = {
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
}

export type PdvOrderCardDetailItem = {
  id: string
  quantity: number
  unitPrice?: number
  totalPrice?: number
  notes?: string | null
  product?: { id: string; name: string } | null
  variants?: { name: string; price?: number }[]
  extras?: { name: string; price?: number }[]
}

export type PdvOrderCardDetail = {
  notes?: string | null
  deliveryAddress?: string | null
  deliveryCity?: string | null
  deliveryState?: string | null
  deliveryFee?: number
  items?: PdvOrderCardDetailItem[]
  ifoodDisplay?: IfoodOrderDisplayInfo | null
}

type Props = {
  order: PdvOrderCardOrder
  expanded: boolean
  onToggleExpand: () => void
  detail?: PdvOrderCardDetail
  loadingDetail: boolean
  urgency: OrderUrgencyLevel
  highlightClassName?: string
  pdvNext: OrderStatus | null
  advanceLabel: string
  AdvanceIcon: LucideIcon
  onAdvance: () => void
  onReject: () => void
  onReprint: () => void
  onEdit?: () => void
  reprinting: boolean
  cancelBusy: boolean
  cancelConfirming: boolean
  draggable?: boolean
  onDragStart?: () => void
  onDragOver?: (e: React.DragEvent) => void
  onDrop?: () => void
}

function whatsAppHref(phone: string | null | undefined): string | null {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const normalized = digits.startsWith('55') ? digits : `55${digits}`
  return `https://wa.me/${normalized}`
}

function formatAddressLine(order: PdvOrderCardOrder, detail?: PdvOrderCardDetail): string | null {
  const parts = [
    detail?.deliveryAddress ?? order.deliveryAddress,
    detail?.deliveryCity ?? order.deliveryCity,
    detail?.deliveryState,
  ].filter(Boolean)
  if (!parts.length) return null
  return parts.join(', ')
}

function paymentCollectBadge(order: PdvOrderCardOrder): string | null {
  const pm = String(order.paymentMethod || '').toUpperCase()
  const paid = String(order.paymentStatus || 'pending').toLowerCase() === 'paid'
  if (paid) return null
  if (pm === 'CASH') return 'A cobrar'
  if (pm === 'CREDIT_CARD' || pm === 'DEBIT_CARD') {
    const mode = String(order.cardCheckoutMode || '').toLowerCase()
    if (mode !== 'online') return 'A cobrar'
  }
  return null
}

const iconBtn =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200/80 bg-white text-gray-600 transition hover:bg-gray-50 active:scale-95 disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10'

function IconToolButton({
  href,
  onClick,
  label,
  children,
  className = '',
  disabled,
}: {
  href?: string
  onClick?: () => void
  label: string
  children: React.ReactNode
  className?: string
  disabled?: boolean
}) {
  const cls = `${iconBtn} ${className}`
  if (href) {
    return (
      <Link href={href} className={cls} title={label} aria-label={label}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} title={label} aria-label={label}>
      {children}
    </button>
  )
}

export function PdvOrderCard({
  order,
  expanded,
  onToggleExpand,
  detail,
  loadingDetail,
  urgency,
  highlightClassName = '',
  pdvNext,
  advanceLabel,
  AdvanceIcon,
  onAdvance,
  onReject,
  onReprint,
  onEdit,
  reprinting,
  cancelBusy,
  cancelConfirming,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
}: Props) {
  const created = new Date(order.createdAt)
  const clock = format(created, 'HH:mm', { locale: ptBR })
  const dateShort = format(created, 'dd/MM', { locale: ptBR })
  const relative = formatDistanceToNow(created, { addSuffix: true, locale: ptBR })
  const addressLine = formatAddressLine(order, detail)
  const wa = whatsAppHref(order.customerPhone)
  const methodLabel = pdvPaymentMethodShort(order.paymentMethod)
  const collectBadge = paymentCollectBadge(order)
  const urgencyLabel = orderUrgencyBadgeLabel(urgency)
  const isLate = urgency === 'critical'
  const showPaid =
    String(order.paymentStatus || 'pending').toLowerCase() === 'paid' &&
    isOnlineCheckoutPayment(order)
  const showRemainingDue = Boolean(order.partialPaymentEnabled) && Number(order.remainingDueAmount || 0) > 0

  const urgencyBorder =
    urgency === 'critical'
      ? 'border-red-500/70 ring-1 ring-red-500/30 dark:border-red-400/60'
      : urgency === 'warning'
        ? 'border-amber-400/60 ring-1 ring-amber-400/20 dark:border-amber-500/50'
        : 'border-gray-200/90 dark:border-white/[0.08]'

  const isIfood = String(order.orderSource || '').toUpperCase() === 'IFOOD'
  const ifood = detail?.ifoodDisplay

  const hasExpandable =
    Boolean(addressLine && order.type === 'DELIVERY') ||
    order.itemsCount > 0 ||
    Boolean(detail?.notes) ||
    Boolean(order.customerPhone) ||
    (isIfood && Boolean(ifood))

  return (
    <article
      className={`touch-manipulation rounded-lg border bg-white text-left shadow-sm dark:bg-[#1c1a17] dark:shadow-black/30 ${urgencyBorder} ${highlightClassName}`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div className="p-2">
        {/* Linha 1: arrastar + pedido + SLA + ações */}
        <div className="flex items-center gap-1">
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-gray-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
              <span className="text-[13px] font-extrabold leading-none text-gray-900 dark:text-white">
                #{order.orderNumber}
              </span>
              {urgencyLabel ? (
                <span
                  className={`inline-flex items-center gap-0.5 text-[10px] font-bold leading-none ${
                    isLate ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {isLate ? <AlertTriangle className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
                  {urgencyLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[10px] leading-tight text-gray-500 dark:text-gray-400">
              {dateShort} às {clock}
              <span className="text-gray-400 dark:text-gray-500"> · {relative}</span>
            </p>
            {order.scheduledFor ? (
              <p className="mt-0.5 text-[10px] font-semibold leading-tight text-violet-700 dark:text-violet-300">
                Agendado: {formatDateTime(order.scheduledFor)}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            {order.type === 'DELIVERY' ? (
              <span
                className={`${iconBtn} border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300`}
                title="Delivery"
              >
                <Bike className="h-3.5 w-3.5" />
              </span>
            ) : (
              <span
                className={`${iconBtn} flex items-center gap-0.5 border-amber-500/25 bg-amber-500/10 px-1 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200`}
                title="Retirada / balcão"
              >
                <Store className="h-3.5 w-3.5 shrink-0" />
                <span className="text-[9px] font-bold leading-none">Retirada</span>
              </span>
            )}
            {onEdit ? (
              <IconToolButton onClick={onEdit} label="Editar pedido">
                <Pencil className="h-3 w-3" />
              </IconToolButton>
            ) : (
              <IconToolButton href={`/orders/${order.id}`} label="Editar pedido">
                <Pencil className="h-3 w-3" />
              </IconToolButton>
            )}
            <IconToolButton onClick={onReprint} label="Reimprimir" disabled={reprinting}>
              {reprinting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Printer className="h-3 w-3" />}
            </IconToolButton>
            {wa ? (
              <IconToolButton href={wa} label="WhatsApp" className="text-emerald-600 dark:text-emerald-400">
                <MessageCircle className="h-3 w-3" />
              </IconToolButton>
            ) : null}
          </div>
        </div>

        {/* Origem + cliente */}
        <div className="mt-1 flex min-w-0 items-center gap-1.5">
          <OrderSourceBadge source={order.orderSource} hideCheckout logoOnly className="shrink-0" />
          <p className="min-w-0 truncate text-[12px] font-semibold leading-tight text-gray-800 dark:text-gray-100">
            {order.customerName || 'Cliente não identificado'}
          </p>
        </div>

        {addressLine && order.type === 'DELIVERY' ? (
          <p
            className={`mt-0.5 text-[10px] leading-snug text-gray-600 dark:text-gray-300 ${
              expanded ? '' : 'line-clamp-1'
            }`}
          >
            {addressLine}
          </p>
        ) : null}

        {order.deliveryDriverName ? (
          <p className="mt-0.5 truncate text-[10px] text-gray-500 dark:text-gray-400">
            Entregador: {order.deliveryDriverName}
          </p>
        ) : null}

        {hasExpandable ? (
          <button
            type="button"
            onClick={onToggleExpand}
            className="mt-0.5 flex w-full items-center justify-end gap-0.5 text-[10px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            {expanded ? (
              <>
                Ver menos
                <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Ver mais
                <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        ) : null}

        {expanded ? (
          <div className="mt-1 space-y-1 border-t border-gray-100 pt-1 dark:border-white/[0.06]">
            {order.customerPhone ? (
              <p className="text-[10px] text-gray-500 dark:text-gray-400">{order.customerPhone}</p>
            ) : null}

            {loadingDetail ? (
              <div className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-gray-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                Carregando…
              </div>
            ) : null}

            {detail?.items?.length ? (
              <ul className="max-h-40 space-y-0.5 overflow-y-auto text-[10px] leading-tight">
                {detail.items.map((item) => {
                  const name = resolveOrderItemDisplayName(item.product?.name || 'Item', item.notes)
                  const linePrice =
                    item.unitPrice ??
                    (item.totalPrice != null && item.quantity ? item.totalPrice / item.quantity : 0)
                  const mods = [
                    ...(item.variants?.map((v) => formatStoredModifierLine(v.name, v.price)) ?? []),
                    ...(item.extras?.map((e) => formatStoredModifierLine(e.name, e.price)) ?? []),
                  ].filter(Boolean)
                  return (
                    <li key={item.id} className="grid grid-cols-[3.25rem_1.25rem_1fr] gap-x-1 gap-y-0">
                      <span className="tabular-nums text-gray-500 dark:text-gray-400">
                        {formatCurrency(linePrice)}
                      </span>
                      <span className="font-semibold text-gray-700 dark:text-gray-300">{item.quantity}</span>
                      <span className="min-w-0 font-medium text-gray-800 dark:text-gray-100">{name}</span>
                      {mods.length ? (
                        <span className="col-span-3 pl-[4.5rem] text-[9px] text-gray-500 dark:text-gray-400">
                          {mods.join(' · ')}
                        </span>
                      ) : null}
                    </li>
                  )
                })}
                {detail.deliveryFee != null && detail.deliveryFee > 0 ? (
                  <li className="grid grid-cols-[3.25rem_1.25rem_1fr] gap-x-1 text-gray-600 dark:text-gray-300">
                    <span className="tabular-nums text-gray-500">{formatCurrency(detail.deliveryFee)}</span>
                    <span />
                    <span>Taxa de entrega</span>
                  </li>
                ) : null}
              </ul>
            ) : !loadingDetail ? (
              <p className="text-[10px] text-gray-500 dark:text-gray-400">{order.itemsCount} item(ns)</p>
            ) : null}

            {isIfood && ifood ? (
              <div className="space-y-1 rounded border border-red-500/20 bg-red-50/50 px-1.5 py-1 dark:border-red-400/25 dark:bg-red-950/20">
                <p className="text-[9px] font-bold uppercase tracking-wide text-red-800 dark:text-red-300">
                  iFood
                </p>
                {ifood.fulfillmentLabel ? (
                  <p className="text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                    Modalidade: {ifood.fulfillmentLabel}
                  </p>
                ) : null}
                {ifood.scheduleLabel ? (
                  <p className="text-[10px] font-semibold text-violet-800 dark:text-violet-200">
                    Entrega/agendamento: {ifood.scheduleLabel}
                  </p>
                ) : null}
                {ifood.preparationStartLabel ? (
                  <p className="text-[10px] text-gray-700 dark:text-gray-300">
                    Preparo a partir de: {ifood.preparationStartLabel}
                  </p>
                ) : null}
                {ifood.paymentLines.length > 0 ? (
                  <ul className="space-y-0.5 text-[10px] text-gray-800 dark:text-gray-200">
                    {ifood.paymentLines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                ) : null}
                {ifood.pendingAmount != null && ifood.pendingAmount > 0 ? (
                  <p className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    A cobrar na entrega: {formatCurrency(ifood.pendingAmount)}
                  </p>
                ) : null}
                {ifood.benefits.length > 0 ? (
                  <ul className="space-y-0.5 text-[10px] text-gray-700 dark:text-gray-300">
                    {ifood.benefits.map((b, i) => (
                      <li key={i}>
                        {b.targetLabel}: {formatCurrency(b.amount)}
                        {b.campaignName ? ` · ${b.campaignName}` : ''}
                        {b.sponsors.length ? ` (${b.sponsors.join('; ')})` : ''}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {ifood.customerDocument ? (
                  <p className="text-[10px] text-gray-700 dark:text-gray-300">
                    {ifood.documentType || 'Doc.'}: {ifood.customerDocument}
                  </p>
                ) : null}
                {ifood.pickupCode ? (
                  <p className="text-[10px] font-bold text-gray-900 dark:text-white">
                    Código de coleta: {ifood.pickupCode}
                  </p>
                ) : null}
              </div>
            ) : null}

            {detail?.notes ? (
              <p className="line-clamp-3 rounded bg-amber-50/90 px-1.5 py-0.5 text-[10px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Obs.: {detail.notes}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Total + status */}
        <div className="mt-1.5 flex items-end justify-between gap-2 border-t border-gray-100 pt-1.5 dark:border-white/[0.06]">
          <div className="min-w-0">
            <p className="text-base font-extrabold leading-none tabular-nums text-gray-900 dark:text-white">
              {formatCurrency(order.total)}
            </p>
            {methodLabel ? (
              <p className="mt-0.5 text-[10px] font-medium text-gray-600 dark:text-gray-400">{methodLabel}</p>
            ) : null}
          </div>
          <div className="flex max-w-[55%] flex-wrap justify-end gap-0.5">
            <span
              className={`inline-flex rounded px-1 py-px text-[9px] font-semibold leading-tight ${getStatusColor(order.status)}`}
            >
              {ORDER_STATUS_LABELS[order.status] || order.status}
            </span>
            {showPaid ? (
              <span className="inline-flex rounded bg-green-100 px-1 py-px text-[9px] font-bold text-green-800 dark:bg-green-900/50 dark:text-green-300">
                Pago
              </span>
            ) : null}
            {collectBadge ? (
              <span className="inline-flex rounded bg-blue-50 px-1 py-px text-[9px] font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                {collectBadge}
              </span>
            ) : null}
            {showRemainingDue ? (
              <span className="inline-flex rounded bg-violet-50 px-1 py-px text-[9px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                Saldo {formatCurrency(Number(order.remainingDueAmount || 0))}
              </span>
            ) : null}
          </div>
        </div>

        {/* Ações */}
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onReject}
            disabled={cancelBusy}
            className={`min-h-9 rounded-md border-2 bg-white px-2 py-1.5 text-xs font-bold transition active:scale-[0.98] disabled:opacity-60 dark:bg-transparent ${
              cancelConfirming
                ? 'border-red-700 text-red-700 dark:border-red-500 dark:text-red-400'
                : 'border-red-500 text-red-600 hover:bg-red-50 dark:border-red-500/80 dark:text-red-400 dark:hover:bg-red-950/30'
            }`}
          >
            {cancelBusy ? (
              <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" />
            ) : cancelConfirming ? (
              'Confirmar?'
            ) : (
              'Recusar'
            )}
          </button>
          <button
            type="button"
            onClick={onAdvance}
            disabled={!pdvNext}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-md bg-emerald-600 px-2 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            title={advanceLabel}
          >
            <AdvanceIcon className="h-3.5 w-3.5 shrink-0" />
            Avançar
          </button>
        </div>
      </div>
    </article>
  )
}

function getStatusColor(status: OrderStatus) {
  switch (status) {
    case OrderStatus.PENDING:
    case OrderStatus.CONFIRMED:
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
    case OrderStatus.PREPARING:
    case OrderStatus.READY:
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
    case OrderStatus.OUT_FOR_DELIVERY:
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'
    default:
      return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
  }
}
