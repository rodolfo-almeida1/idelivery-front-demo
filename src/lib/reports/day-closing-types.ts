/** JSON retornado por GET /api/reports/day-closing (uso no client). */

export type DayClosingOrderItem = {
  productName: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes: string | null
  variants: string[]
  extras: string[]
}

export type DayClosingOrder = {
  id: string
  orderNumber: string
  createdAt: string
  status: string
  statusLabel: string
  type: string
  typeLabel: string
  customerName: string
  customerPhone: string | null
  deliveryAddress: string | null
  subtotal: number
  deliveryFee: number
  discount: number
  total: number
  paymentMethod: string | null
  paymentMethodLabel: string
  paymentStatus: string | null
  paymentStatusLabel: string
  cardModeLabel: string | null
  paymentSummaryLine: string
  notes: string | null
  items: DayClosingOrderItem[]
}

export type DayClosingComanda = {
  id: string
  closedAt: string | null
  mesaName: string
  subtotal: number
  discount: number
  total: number
  paymentMethod: string | null
  items: string[]
}

export type DayClosingPayload = {
  dateYmd: string
  dateLabel: string
  tenantName: string
  generatedAtLabel: string
  summary: {
    ordersCount: number
    ordersCancelledCount: number
    subtotalSum: number
    deliveryFeeSum: number
    discountSum: number
    totalSum: number
    byPaymentMethod: { key: string; label: string; count: number; total: number }[]
    byOrderType: { key: string; label: string; count: number; total: number }[]
    byStatus: { key: string; label: string; count: number }[]
  }
  orders: DayClosingOrder[]
  cancelledOrders: DayClosingOrder[]
  productTotals: { name: string; quantity: number; revenue: number }[]
  comandas: DayClosingComanda[]
  comandasSummary: { count: number; total: number } | null
}
