import { OrderStatus } from '@prisma/client'

/** Mapeia código de evento do webhook iFood → status interno (quando o parceiro age no portal iFood). */
export function mapIfoodEventCodeToOrderStatus(eventCode: string): OrderStatus | null {
  const code = eventCode.trim().toUpperCase().replace(/^ORDER_/, '')

  if (code === 'CANCELLED' || code === 'CAN') {
    return OrderStatus.CANCELLED
  }

  if (code === 'CONCLUDED' || code === 'CON' || code === 'DELIVERED') {
    return OrderStatus.DELIVERED
  }

  if (code === 'DISPATCHED' || code === 'DSP') {
    return OrderStatus.OUT_FOR_DELIVERY
  }

  if (code === 'READY_TO_PICKUP' || code === 'RTP' || code === 'READY') {
    return OrderStatus.READY
  }

  if (
    code === 'PREPARATION_STARTED' ||
    code === 'PRS' ||
    code === 'START_PREPARATION' ||
    code === 'IN_PREPARATION'
  ) {
    return OrderStatus.PREPARING
  }

  if (code === 'CONFIRMED' || code === 'CFM') {
    return OrderStatus.CONFIRMED
  }

  return null
}

const FORWARD_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENDING]: 0,
  [OrderStatus.CONFIRMED]: 1,
  [OrderStatus.PREPARING]: 2,
  [OrderStatus.READY]: 3,
  [OrderStatus.OUT_FOR_DELIVERY]: 4,
  [OrderStatus.DELIVERED]: 5,
  [OrderStatus.CANCELLED]: 99,
}

/** Evita rebaixar status local; cancelamento sempre aplica. */
export function shouldApplyInboundIfoodStatus(
  current: OrderStatus,
  incoming: OrderStatus
): boolean {
  if (incoming === OrderStatus.CANCELLED) return current !== OrderStatus.CANCELLED
  if (current === OrderStatus.CANCELLED || current === OrderStatus.DELIVERED) {
    return false
  }
  return (FORWARD_RANK[incoming] ?? 0) > (FORWARD_RANK[current] ?? 0)
}

/** Eventos que indicam pedido novo (buscar detalhes e criar no painel). */
export function isIfoodNewOrderEventCode(eventCode: string): boolean {
  const code = eventCode.trim().toUpperCase().replace(/^ORDER_/, '')
  return (
    code === 'PLACED' ||
    code === 'PLC' ||
    code === 'CONFIRMED' ||
    code === 'CFM' ||
    code === 'INTEGRATED' ||
    code === 'ITG'
  )
}
