import { extractIfoodOrderItems } from './extract-order-items'
import { parseIfoodOrderDeliveryContext } from './order-context'
import type { NormalizedIfoodWebhookOrder } from './types'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  return Number.isFinite(n) ? n : fallback
}

function formatDeliveryAddress(da: Record<string, unknown> | null): string | undefined {
  if (!da) return undefined
  const formatted = str(da.formattedAddress)
  if (formatted) return formatted
  const parts = [str(da.streetName), str(da.streetNumber), str(da.neighborhood), str(da.complement), str(da.reference)]
    .filter(Boolean)
    .join(', ')
  return parts || undefined
}

/**
 * Converte resposta de GET /order/v1.0/orders/{id} no formato usado por `processIfoodWebhookRequest`.
 * `eventId` vem do webhook de eventos (id do evento).
 */
export function mapIfoodMerchantOrderDetailsToNormalized(
  order: unknown,
  eventId: string
): { ok: true; data: NormalizedIfoodWebhookOrder } | { ok: false; message: string } {
  const r = asRecord(order)
  if (!r) return { ok: false, message: 'Pedido iFood inválido' }

  const merchant = asRecord(r.merchant)
  const merchantId = str(merchant?.id)
  const externalOrderId = str(r.id)
  if (!merchantId) return { ok: false, message: 'merchant.id ausente no pedido iFood' }
  if (!externalOrderId) return { ok: false, message: 'id do pedido ausente' }

  const customer = asRecord(r.customer)
  const customerName = str(customer?.name) || 'Cliente iFood'
  const phone = asRecord(customer?.phone)
  const customerPhone = str(phone?.number) || undefined

  const delivery = asRecord(r.delivery)
  const da = delivery ? asRecord(delivery.deliveryAddress) : null
  const deliveryAddress = formatDeliveryAddress(da)
  const deliveryCity = da ? str(da.city) || undefined : undefined

  const totalBlock = asRecord(r.total)
  const total = num(totalBlock?.orderAmount, NaN)
  if (!Number.isFinite(total) || total < 0) {
    return { ok: false, message: 'total.orderAmount inválido no pedido iFood' }
  }
  const deliveryFee = Math.max(0, num(totalBlock?.deliveryFee, 0))

  const rawItems = r.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, message: 'Lista de itens vazia no pedido iFood' }
  }

  const items = extractIfoodOrderItems(rawItems).map((it) => ({
    name: it.name,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    totalPrice: it.totalPrice,
    notes: it.customerNotes,
    variants: it.variants,
    extras: it.extras,
  }))

  if (items.length === 0) return { ok: false, message: 'Nenhum item válido no pedido iFood' }
  for (const it of items) {
    if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
      return { ok: false, message: `Item "${it.name}" sem preço unitário válido` }
    }
  }

  const { orderType } = parseIfoodOrderDeliveryContext(r)

  return {
    ok: true,
    data: {
      merchantId,
      eventId: eventId.trim() || `${externalOrderId}-${Date.now()}`,
      externalOrderId,
      orderType,
      customerName,
      customerPhone,
      deliveryAddress,
      deliveryCity,
      deliveryFee,
      total,
      items,
    },
  }
}
