import type { NormalizedQueroDeliveryWebhookOrder } from './types'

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

/** Valor monetário: número direto ou `{ value: number }` (API Quero). */
function moneyValue(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const o = asRecord(v)
  if (o && typeof o.value === 'number' && Number.isFinite(o.value)) return o.value
  return NaN
}

/**
 * Aceita:
 * - Resposta da API `{ r: true, data: { ...order } }`
 * - Objeto pedido no topo ou em `order`
 * - Envelope de middleware: `{ placeId, eventId, order: {...} }`
 */
export function parseQueroDeliveryInboundWebhookPayload(body: unknown):
  | { ok: true; data: NormalizedQueroDeliveryWebhookOrder }
  | { ok: false; message: string } {
  const root = asRecord(body)
  if (!root) {
    return { ok: false, message: 'Corpo JSON inválido' }
  }

  let order = root
  if (root.r === true && root.data != null) {
    const data = asRecord(root.data)
    if (data) order = data
  }
  if (order.id == null && order.orderId == null) {
    const nested = asRecord(root.order)
    if (nested) order = nested
  }

  const merchant = asRecord(order.merchant)
  const placeId = str(
    root.placeId ?? order.placeId ?? merchant?.id ?? asRecord(root.merchant)?.id
  )
  if (!placeId) {
    return { ok: false, message: 'placeId (ou merchant.id) é obrigatório para roteamento do webhook' }
  }

  const externalOrderId = str(order.id ?? order.orderId ?? root.orderId)
  if (!externalOrderId) {
    return { ok: false, message: 'ID do pedido (id) é obrigatório' }
  }

  const lastEvent = str(order.lastEvent ?? root.lastEvent)
  const eventId = str(
    root.eventId ??
      root.webhookEventId ??
      (lastEvent ? `${externalOrderId}:${lastEvent}` : `${externalOrderId}:snapshot`)
  )
  if (!eventId) {
    return { ok: false, message: 'eventId não pôde ser derivado do payload' }
  }

  const customer = asRecord(order.customer) ?? asRecord(root.customer)
  const customerName = str(customer?.name ?? order.customerName ?? root.customerName ?? 'Cliente Quero Delivery')

  const phoneBlock = asRecord(customer?.phone)
  const ext = str(phoneBlock?.extension)
  const numPart = str(phoneBlock?.number ?? customer?.phone ?? order.customerPhone ?? root.customerPhone)
  const customerPhone =
    numPart && ext && ext !== '0' && ext !== '00'
      ? `${numPart}${ext}`
      : numPart || undefined

  const delivery = asRecord(order.delivery)
  const addr = asRecord(delivery?.deliveryAddress)
  const deliveryAddress =
    str(
      addr?.formattedAddress ??
        delivery?.deliveryAddressFormatted ??
        order.deliveryAddress ??
        root.deliveryAddress
    ) ||
    [str(addr?.street), str(addr?.number), str(addr?.district), str(addr?.city), str(addr?.state)]
      .filter(Boolean)
      .join(', ') ||
    undefined

  const deliveryCity = str(addr?.city ?? order.deliveryCity ?? root.deliveryCity) || undefined

  const totalBlock = asRecord(order.total)
  const total = moneyValue(
    totalBlock?.orderAmount ?? totalBlock?.order_amount ?? order.total ?? root.total
  )
  if (!Number.isFinite(total) || total < 0) {
    return { ok: false, message: 'Total do pedido inválido ou ausente' }
  }

  let deliveryFee = 0
  const otherFees = order.otherFees ?? root.otherFees
  if (Array.isArray(otherFees)) {
    for (const f of otherFees) {
      const fr = asRecord(f)
      if (!fr) continue
      const t = str(fr.type)
      if (t === 'DELIVERY_FEE' || t === 'SERVICE_FEE') {
        deliveryFee += moneyValue(fr.price)
      }
    }
  }
  if (!Number.isFinite(deliveryFee) || deliveryFee < 0) {
    deliveryFee = num(delivery?.fee ?? order.deliveryFee ?? root.deliveryFee, 0)
  }

  const rawItems = order.items ?? root.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, message: 'Lista de itens vazia ou ausente' }
  }

  const items: NormalizedQueroDeliveryWebhookOrder['items'] = []
  for (const row of rawItems) {
    const ir = asRecord(row)
    if (!ir) continue
    const name = str(ir.name ?? ir.description ?? 'Item')
    const quantity = Math.max(1, Math.floor(num(ir.quantity, 1)))
    let unitPrice = moneyValue(ir.unitPrice ?? ir.unit_price ?? ir.price)
    const lineTotal = moneyValue(ir.totalPrice ?? ir.total_price ?? ir.subtotal)
    if (!Number.isFinite(unitPrice) && Number.isFinite(lineTotal) && quantity > 0) {
      unitPrice = Math.round((lineTotal / quantity) * 100) / 100
    }
    const extra = str(ir.specialInstructions ?? ir.notes ?? ir.observations)
    const lineLabel = extra ? `${name} — ${extra}` : name
    items.push({
      name,
      quantity,
      unitPrice,
      notes: lineLabel.length > 600 ? `${lineLabel.slice(0, 597)}...` : lineLabel,
    })
  }

  if (items.length === 0) {
    return { ok: false, message: 'Nenhum item válido no payload' }
  }

  for (const it of items) {
    if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
      return { ok: false, message: `Item "${it.name}" sem preço unitário válido` }
    }
  }

  return {
    ok: true,
    data: {
      placeId,
      eventId,
      externalOrderId,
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
