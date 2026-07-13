import type { OrderType } from '@prisma/client'

/**
 * Pedido já normalizado para persistência interna.
 * O formato bruto do iFood varia por evento; o parser aceita chaves comuns + objeto `order` aninhado.
 */
export type NormalizedIfoodWebhookOrder = {
  merchantId: string
  eventId: string
  externalOrderId: string
  /** DELIVERY, PICKUP (TAKEOUT) ou DINE_IN conforme API iFood */
  orderType: OrderType
  customerName: string
  customerPhone?: string
  deliveryAddress?: string
  deliveryCity?: string
  deliveryFee: number
  total: number
  items: Array<{
    name: string
    quantity: number
    unitPrice: number
    totalPrice?: number
    /** Observação do cliente no item (iFood `observations`) */
    notes?: string
    variants?: Array<{ name: string; price: number }>
    extras?: Array<{ name: string; price: number }>
  }>
}
