import { OrderStatus, OrderType } from '@prisma/client'
import { getBusinessWorkflow, canSkipStatus, getOrderStatusFlow } from './business-workflows'

/**
 * Verifica se é possível mudar de um status para outro
 * Considera o tipo de negócio e os status que podem ser pulados
 */
export function canChangeStatus(
  currentStatus: OrderStatus,
  newStatus: OrderStatus,
  businessType: string | null
): boolean {
  // Cancelar pode ser feito de qualquer status (exceto DELIVERED e CANCELLED)
  if (newStatus === OrderStatus.CANCELLED) {
    return currentStatus !== OrderStatus.DELIVERED && currentStatus !== OrderStatus.CANCELLED
  }

  // Não pode voltar para um status anterior se já passou dele
  const flow = getOrderStatusFlow(businessType)
  const currentIndex = flow.indexOf(currentStatus)
  const newIndex = flow.indexOf(newStatus)

  // Se algum dos status não está no fluxo, não permite
  if (currentIndex === -1 || newIndex === -1) {
    return false
  }

  // Permite avançar ou voltar um passo
  // Também permite pular status se o tipo de negócio permite
  if (canSkipStatus(businessType, newStatus)) {
    return true
  }

  // Permite avançar ou voltar um passo no fluxo
  return Math.abs(newIndex - currentIndex) <= 1
}

/**
 * Obtém o próximo status possível no fluxo
 */
export function getNextStatus(
  currentStatus: OrderStatus,
  businessType: string | null
): OrderStatus | null {
  const flow = getOrderStatusFlow(businessType)
  const currentIndex = flow.indexOf(currentStatus)

  if (currentIndex < 0 || currentIndex >= flow.length - 1) {
    return null
  }

  return flow[currentIndex + 1]
}

/**
 * Próximo status ao clicar em "avançar" no PDV: uma etapa do fluxo do negócio.
 * Retirada/balcão não usa "saiu para entrega"; de READY vai direto para entregue/retirado.
 */
export function getPdvAdvanceStatus(
  order: { status: OrderStatus; type: OrderType },
  businessType: string | null
): OrderStatus | null {
  const next = getNextStatus(order.status, businessType)
  if (!next) return null
  const pickupLike = order.type === OrderType.PICKUP || order.type === OrderType.DINE_IN
  if (pickupLike && order.status === OrderStatus.READY && next === OrderStatus.OUT_FOR_DELIVERY) {
    return OrderStatus.DELIVERED
  }
  return next
}

/**
 * Obtém o status anterior no fluxo
 */
export function getPreviousStatus(
  currentStatus: OrderStatus,
  businessType: string | null
): OrderStatus | null {
  const flow = getOrderStatusFlow(businessType)
  const currentIndex = flow.indexOf(currentStatus)

  if (currentIndex <= 0) {
    return null
  }

  return flow[currentIndex - 1]
}


