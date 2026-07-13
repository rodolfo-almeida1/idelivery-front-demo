import type { PrismaClient } from '@prisma/client'
import { OrderStatus, OrderType } from '@prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { cardCheckoutModeLabel, orderPaymentSummaryLine, paymentMethodLabel, paymentStatusLabel } from '@/lib/constants/payment-method'
import type { DayClosingComanda, DayClosingOrder, DayClosingPayload } from '@/lib/reports/day-closing-types'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { brazilDayRangeUtcFromYmd } from '@/lib/utils/brazil-time'

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  DELIVERY: 'Delivery',
  PICKUP: 'Retirada / Balcão',
  DINE_IN: 'Consumo no local',
}

function orderTypeLabel(t: OrderType): string {
  return ORDER_TYPE_LABELS[t] || t
}

export async function buildDayClosingPayload(
  prisma: PrismaClient,
  tenantId: string,
  dateYmd: string
): Promise<DayClosingPayload> {
  const { start, end } = brazilDayRangeUtcFromYmd(dateYmd)

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true },
  })
  const tenantName = tenant?.name || 'Loja'

  const ordersRaw = await prisma.order.findMany({
    where: {
      tenantId,
      createdAt: { gte: start, lte: end },
    },
    include: {
      items: {
        include: {
          product: { select: { name: true } },
          variants: { select: { name: true } },
          extras: { select: { name: true } },
        },
      },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  const activeOrders = ordersRaw.filter((o) => o.status !== OrderStatus.CANCELLED)
  const cancelledOrdersRaw = ordersRaw.filter((o) => o.status === OrderStatus.CANCELLED)

  const mapOrder = (order: (typeof ordersRaw)[0]): DayClosingOrder => ({
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt.toISOString(),
    status: String(order.status),
    statusLabel: ORDER_STATUS_LABELS[order.status] || order.status,
    type: String(order.type),
    typeLabel: orderTypeLabel(order.type),
    customerName: order.customerName || order.user?.name || '—',
    customerPhone: order.customerPhone,
    deliveryAddress: order.deliveryAddress,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentMethodLabel: paymentMethodLabel(order.paymentMethod),
    paymentStatus: order.paymentStatus,
    paymentStatusLabel: paymentStatusLabel(order.paymentStatus),
    cardModeLabel: cardCheckoutModeLabel(order.cardCheckoutMode),
    paymentSummaryLine: orderPaymentSummaryLine({
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      cardCheckoutMode: order.cardCheckoutMode,
    }),
    notes: order.notes,
    items: order.items.map((i) => ({
      productName: i.product.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.totalPrice,
      notes: i.notes,
      variants: i.variants.map((v) => v.name),
      extras: i.extras.map((e) => e.name),
    })),
  })

  const orders = activeOrders.map(mapOrder)
  const cancelledOrders = cancelledOrdersRaw.map(mapOrder)

  const subtotalSum = activeOrders.reduce((s, o) => s + o.subtotal, 0)
  const deliveryFeeSum = activeOrders.reduce((s, o) => s + o.deliveryFee, 0)
  const discountSum = activeOrders.reduce((s, o) => s + o.discount, 0)
  const totalSum = activeOrders.reduce((s, o) => s + o.total, 0)

  const payMap = new Map<string, { label: string; count: number; total: number }>()
  for (const o of activeOrders) {
    const key = o.paymentMethod || 'NONE'
    const label = paymentMethodLabel(o.paymentMethod)
    const cur = payMap.get(key) || { label, count: 0, total: 0 }
    cur.count += 1
    cur.total += o.total
    payMap.set(key, cur)
  }
  const byPaymentMethod = Array.from(payMap.entries()).map(([key, v]) => ({
    key,
    label: v.label,
    count: v.count,
    total: v.total,
  }))

  const typeMap = new Map<OrderType, { count: number; total: number }>()
  for (const o of activeOrders) {
    const cur = typeMap.get(o.type) || { count: 0, total: 0 }
    cur.count += 1
    cur.total += o.total
    typeMap.set(o.type, cur)
  }
  const byOrderType = Array.from(typeMap.entries()).map(([key, v]) => ({
    key: String(key),
    label: orderTypeLabel(key),
    count: v.count,
    total: v.total,
  }))

  const statusMap = new Map<OrderStatus, number>()
  for (const o of activeOrders) {
    statusMap.set(o.status, (statusMap.get(o.status) || 0) + 1)
  }
  const byStatus = Array.from(statusMap.entries()).map(([key, count]) => ({
    key: String(key),
    label: ORDER_STATUS_LABELS[key] || key,
    count,
  }))

  const productMap = new Map<string, { quantity: number; revenue: number }>()
  for (const o of activeOrders) {
    for (const i of o.items) {
      const name = i.product.name
      const cur = productMap.get(name) || { quantity: 0, revenue: 0 }
      cur.quantity += i.quantity
      cur.revenue += i.totalPrice
      productMap.set(name, cur)
    }
  }
  const productTotals = Array.from(productMap.entries())
    .map(([name, v]) => ({ name, quantity: v.quantity, revenue: v.revenue }))
    .sort((a, b) => b.revenue - a.revenue)

  const comandasRaw = await prisma.comanda.findMany({
    where: {
      tenantId,
      status: 'CLOSED',
      closedAt: { gte: start, lte: end },
    },
    include: {
      mesa: { select: { name: true } },
      items: { include: { product: { select: { name: true } } } },
    },
    orderBy: { closedAt: 'asc' },
  })

  const paymentLabels: Record<string, string> = {
    CASH: 'Dinheiro',
    CREDIT_CARD: 'Cartão Crédito',
    DEBIT_CARD: 'Cartão Débito',
    PIX: 'PIX',
    ONLINE: 'Online',
  }

  const comandas: DayClosingComanda[] = comandasRaw.map((c) => ({
    id: c.id,
    closedAt: c.closedAt?.toISOString() ?? null,
    mesaName: c.mesa?.name ?? 'Balcão',
    subtotal: c.subtotal,
    discount: c.discount,
    total: c.total,
    paymentMethod: c.paymentMethod,
    items: c.items.map((i) => `${i.quantity}x ${i.product?.name ?? 'Item'}`),
  }))

  const comandasSummary =
    comandasRaw.length > 0
      ? {
          count: comandasRaw.length,
          total: comandasRaw.reduce((s, c) => s + c.total, 0),
        }
      : null

  const [y, m, d] = dateYmd.split('-')
  const dateLabel = `${d}/${m}/${y}`

  return {
    dateYmd,
    dateLabel,
    tenantName,
    generatedAtLabel: formatDateTime(new Date()),
    summary: {
      ordersCount: activeOrders.length,
      ordersCancelledCount: cancelledOrdersRaw.length,
      subtotalSum,
      deliveryFeeSum,
      discountSum,
      totalSum,
      byPaymentMethod,
      byOrderType,
      byStatus,
    },
    orders,
    cancelledOrders,
    productTotals,
    comandas,
    comandasSummary,
  }
}
