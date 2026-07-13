import { OrderType } from '@prisma/client'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

/** Detalhes do pedido (GET /orders/{id}) ou snapshot em `externalPayload.ifoodOrderDetails`. */
export function extractIfoodOrderDetailsFromPayload(externalPayload: unknown): Record<string, unknown> | null {
  const root = asRecord(externalPayload)
  if (!root) return null
  const nested = asRecord(root.ifoodOrderDetails)
  if (nested) return nested
  if (Array.isArray(root.items) && str(root.id)) return root
  return null
}

export type IfoodOrderDeliveryContext = {
  /** Tipo para o gestor iDelivery */
  orderType: OrderType
  /** Entrega com entregador iFood vs loja */
  usesIfoodCourier: boolean
  deliveredBy: string | null
  ifoodOrderType: string | null
}

export function parseIfoodOrderDeliveryContext(
  orderDetails: unknown,
  integrationOnDemandEnabled?: boolean
): IfoodOrderDeliveryContext {
  const r = asRecord(orderDetails)
  const ifoodOrderType = str(r?.orderType) || null
  const upper = (ifoodOrderType ?? '').toUpperCase()

  let orderType: OrderType = OrderType.DELIVERY
  if (upper === 'TAKEOUT' || upper === 'INDOOR') {
    orderType = OrderType.PICKUP
  } else if (upper === 'DINE_IN') {
    orderType = OrderType.DINE_IN
  }

  const delivery = asRecord(r?.delivery)
  const deliveredBy = str(delivery?.deliveredBy) || str(delivery?.delivered_by) || null
  const deliveredUpper = (deliveredBy ?? '').toUpperCase()

  let usesIfoodCourier = deliveredUpper === 'IFOOD'
  if (!deliveredBy && integrationOnDemandEnabled && orderType === OrderType.DELIVERY) {
    usesIfoodCourier = true
  }
  if (deliveredUpper === 'MERCHANT' || deliveredUpper === 'STORE') {
    usesIfoodCourier = false
  }

  return {
    orderType,
    usesIfoodCourier,
    deliveredBy: deliveredBy || null,
    ifoodOrderType,
  }
}

export function buildIfoodExternalPayload(orderDetails: unknown, webhookEvent?: unknown): object {
  const base: Record<string, unknown> = {}
  if (orderDetails != null) {
    base.ifoodOrderDetails = orderDetails
  }
  if (webhookEvent != null) {
    base.ifoodWebhookEvent = webhookEvent
  }
  return base
}
