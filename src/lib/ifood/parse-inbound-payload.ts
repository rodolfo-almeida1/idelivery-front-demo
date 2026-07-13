import { extractIfoodOrderItems } from './extract-order-items'
import { parseIfoodOrderDeliveryContext } from './order-context'
import type { NormalizedIfoodWebhookOrder } from './types'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>
  }
  return null
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) ? n : fallback
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

/**
 * Aceita payload flexível (homologação / documentação oficial ainda em evolução).
 * Espera no mínimo: identificação do evento, merchant, pedido e itens com totais.
 */
export function parseIfoodInboundWebhookPayload(body: unknown):
  | { ok: true; data: NormalizedIfoodWebhookOrder }
  | { ok: false; message: string } {
  const root = asRecord(body)
  if (!root) {
    return { ok: false, message: 'Corpo JSON inválido' }
  }

  const merchantId = str(root.merchantId ?? root.merchant_id ?? asRecord(root.merchant)?.id)
  if (!merchantId) {
    return { ok: false, message: 'merchantId é obrigatório para roteamento do webhook' }
  }

  const eventId = str(root.eventId ?? root.id ?? root.code ?? root.event_id)
  if (!eventId) {
    return { ok: false, message: 'Campo eventId (ou id) é obrigatório' }
  }

  const orderBlock = asRecord(root.order) ?? root
  const externalOrderId = str(
    orderBlock?.id ?? orderBlock?.orderId ?? root.orderId ?? root.externalOrderId
  )
  if (!externalOrderId) {
    return { ok: false, message: 'ID do pedido no marketplace é obrigatório' }
  }

  const customer = asRecord(orderBlock?.customer) ?? asRecord(root.customer)
  const customerName = str(
    customer?.name ?? orderBlock?.customerName ?? root.customerName ?? 'Cliente iFood'
  )

  const customerPhone = str(customer?.phone ?? orderBlock?.customerPhone ?? root.customerPhone) || undefined

  const delivery = asRecord(orderBlock?.delivery) ?? asRecord(root.delivery)
  const deliveryAddress =
    str(delivery?.address ?? orderBlock?.deliveryAddress ?? root.deliveryAddress) || undefined
  const deliveryCity = str(delivery?.city ?? orderBlock?.deliveryCity ?? root.deliveryCity) || undefined

  const totalBlock = asRecord(orderBlock?.total) ?? asRecord(root.total)
  const total = num(
    totalBlock?.orderAmount ?? totalBlock?.value ?? orderBlock?.total ?? root.total,
    NaN
  )
  if (!Number.isFinite(total) || total < 0) {
    return { ok: false, message: 'Total do pedido inválido ou ausente' }
  }

  const deliveryFee = num(
    orderBlock?.deliveryFee ?? orderBlock?.delivery_fee ?? root.deliveryFee ?? delivery?.fee,
    0
  )

  const rawItems = orderBlock?.items ?? root.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, message: 'Lista de itens vazia ou ausente' }
  }

  const extracted = extractIfoodOrderItems(rawItems)

  if (extracted.length === 0) {
    return { ok: false, message: 'Nenhum item válido no payload' }
  }

  const items = extracted.map((it) => ({
    name: it.name,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    totalPrice: it.totalPrice,
    notes: it.customerNotes,
    variants: it.variants,
    extras: it.extras,
  }))

  for (const it of items) {
    const unitOk = Number.isFinite(it.unitPrice) && it.unitPrice >= 0
    const totalOk = it.totalPrice != null && it.totalPrice >= 0
    if (!unitOk && !totalOk) {
      return { ok: false, message: `Item "${it.name}" sem preço válido` }
    }
  }

  const orderBlockForType = asRecord(orderBlock) ?? root
  const { orderType } = parseIfoodOrderDeliveryContext(orderBlockForType)

  return {
    ok: true,
    data: {
      merchantId,
      eventId,
      externalOrderId,
      orderType,
      customerName,
      customerPhone,
      deliveryAddress,
      deliveryCity,
      deliveryFee: Math.max(0, deliveryFee),
      total,
      items,
    },
  }
}
