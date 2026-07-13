import type { OrderPrintData } from '@/lib/printers/thermal-printer'
import {
  resolveOrderItemDisplayName,
  stripDisplayMarkerFromNotes,
} from '@/lib/orders/order-item-display-name'

type OrderWithPrintRelations = {
  orderNumber: string
  customerName: string | null
  customerPhone: string | null
  deliveryAddress: string | null
  createdAt: Date
  subtotal: number
  deliveryFee: number | null
  discount: number | null
  total: number
  paymentMethod: string | null
  paymentStatus: string | null
  cardCheckoutMode: string | null
  notes: string | null
  type: string
  scheduledFor?: Date | string | null
  user?: { name: string | null; phone: string | null } | null
  tenant?: { name: string | null } | null
  items: Array<{
    quantity: number
    totalPrice: number
    notes: string | null
    product: { name: string; description?: string | null; category?: { name: string } | null }
    variants: Array<{ name: string; price: number }>
    extras: Array<{ name: string; price: number }>
  }>
}

export function mapOrderToPrintData(order: OrderWithPrintRelations): OrderPrintData {
  return {
    orderNumber: order.orderNumber,
    customerName: order.user?.name || order.customerName || 'Cliente não cadastrado',
    customerPhone: order.customerPhone || order.user?.phone || null,
    customerAddress: order.deliveryAddress || undefined,
    createdAt: order.createdAt,
    orderType: order.type,
    scheduledFor: order.scheduledFor ?? null,
    items: order.items.map((item) => ({
      name: resolveOrderItemDisplayName(item.product.name, item.notes),
      quantity: item.quantity,
      price: item.quantity > 0 ? item.totalPrice / item.quantity : item.totalPrice,
      notes: stripDisplayMarkerFromNotes(item.notes) ?? item.notes,
      categoryName: item.product.category?.name ?? null,
      description: item.product.description ?? null,
      variants: item.variants.map((v) => ({ name: v.name, price: v.price })),
      extras: item.extras.map((e) => ({ name: e.name, price: e.price })),
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee || undefined,
    discount: order.discount || undefined,
    total: order.total,
    paymentMethod: order.paymentMethod || undefined,
    paymentStatus: order.paymentStatus,
    cardCheckoutMode: order.cardCheckoutMode,
    notes: order.notes || undefined,
    tenantName: order.tenant?.name || 'Loja',
  }
}
