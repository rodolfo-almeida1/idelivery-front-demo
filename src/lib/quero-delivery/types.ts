/**
 * Pedido normalizado a partir do JSON da API Quero Delivery (api.quero.io),
 * compatível com o modelo descrito no cliente npm `querodelivery`.
 */
export type NormalizedQueroDeliveryWebhookOrder = {
  placeId: string
  eventId: string
  externalOrderId: string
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
    notes?: string
  }>
}
