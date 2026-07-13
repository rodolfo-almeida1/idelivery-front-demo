/** Formato dos pedidos em GET /api/driver-app/orders (app entregador) */

export type DriverOrderItem = {
  id: string
  productName: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes: string | null
  variants: { name: string; price: number }[]
  extras: { name: string; price: number }[]
}

export type DriverOrderPayload = {
  id: string
  orderNumber: string | null
  customerName: string
  customerPhone: string | null
  deliveryAddress: string
  deliveryLatitude: number | null
  deliveryLongitude: number | null
  subtotal: number
  deliveryFee: number
  discount: number
  total: number
  customerNotes: string | null
  paymentMethod: string | null
  orderType: string
  status: 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED'
  createdAt: string
  deliveredAt: string | null
  attemptsCount?: number
  etaMinutes?: number | null
  slaDelayMinutes?: number
  items: DriverOrderItem[]
}

/** Garante campos novos quando o pedido vem de cache antigo (localStorage). */
export function normalizeDriverOrder(raw: unknown): DriverOrderPayload {
  const o = raw as Partial<DriverOrderPayload> & { id: string; total: number; status: DriverOrderPayload['status'] }
  return {
    id: o.id,
    orderNumber: o.orderNumber ?? null,
    customerName: o.customerName ?? 'Cliente',
    customerPhone: o.customerPhone ?? null,
    deliveryAddress: o.deliveryAddress ?? 'Endereço não informado',
    deliveryLatitude: o.deliveryLatitude ?? null,
    deliveryLongitude: o.deliveryLongitude ?? null,
    subtotal: typeof o.subtotal === 'number' ? o.subtotal : typeof o.total === 'number' ? o.total : 0,
    deliveryFee: typeof o.deliveryFee === 'number' ? o.deliveryFee : 0,
    discount: typeof o.discount === 'number' ? o.discount : 0,
    total: typeof o.total === 'number' ? o.total : 0,
    customerNotes: o.customerNotes ?? null,
    paymentMethod: o.paymentMethod ?? null,
    orderType: o.orderType ?? 'DELIVERY',
    status: o.status,
    createdAt: o.createdAt ?? new Date().toISOString(),
    deliveredAt: o.deliveredAt ?? null,
    attemptsCount: o.attemptsCount,
    etaMinutes: o.etaMinutes,
    slaDelayMinutes: o.slaDelayMinutes,
    items: Array.isArray(o.items) ? (o.items as DriverOrderItem[]) : [],
  }
}
