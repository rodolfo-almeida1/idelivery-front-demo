import { OrderCommercialType, OrderStatus, OrderType } from '@prisma/client'

export function isPartyScheduledOrderRecord(order: {
  commercialType?: string | null
  scheduledFor?: Date | string | null
}): boolean {
  return order.commercialType === OrderCommercialType.PARTY_PREORDER && Boolean(order.scheduledFor)
}

/** Encomendas agendadas não entram em produção automaticamente ao confirmar pagamento online. */
export function shouldHoldPartyScheduledInReceived(order: {
  commercialType?: string | null
  scheduledFor?: Date | string | null
}): boolean {
  return isPartyScheduledOrderRecord(order)
}

/** Próximo status ao avançar pedido na aba Agendados do PDV. */
export function getPartyScheduledAdvanceStatus(order: {
  status: OrderStatus
  type: OrderType | string
}): OrderStatus | null {
  if (order.status === OrderStatus.PENDING || order.status === OrderStatus.CONFIRMED) {
    return OrderStatus.PREPARING
  }
  if (order.status === OrderStatus.PREPARING) {
    return order.type === OrderType.DELIVERY ? OrderStatus.OUT_FOR_DELIVERY : OrderStatus.READY
  }
  if (order.status === OrderStatus.OUT_FOR_DELIVERY || order.status === OrderStatus.READY) {
    return OrderStatus.DELIVERED
  }
  return null
}

export function partyScheduledAdvanceTitle(
  next: OrderStatus | null,
  orderType: OrderType | string
): string {
  if (!next) return 'Avançar status'
  if (next === OrderStatus.PREPARING) return 'Enviar para produção'
  if (next === OrderStatus.OUT_FOR_DELIVERY) return 'Saiu para entrega'
  if (next === OrderStatus.READY) return 'Pronto para retirada'
  if (next === OrderStatus.DELIVERED) {
    return orderType === OrderType.DELIVERY ? 'Marcar entregue' : 'Marcar retirado'
  }
  return 'Avançar status'
}

/** Transições permitidas na aba Agendados (pula CONFIRMED e READY no delivery). */
export function isPartyScheduledAdvanceTransition(
  order: {
    commercialType?: string | null
    scheduledFor?: Date | string | null
    type: OrderType | string
    status: OrderStatus
  },
  newStatus: OrderStatus
): boolean {
  if (!isPartyScheduledOrderRecord(order)) return false
  return getPartyScheduledAdvanceStatus(order) === newStatus
}
