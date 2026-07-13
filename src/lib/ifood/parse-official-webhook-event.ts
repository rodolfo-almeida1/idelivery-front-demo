function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

/**
 * Ping de presença / botão "Testar conexão" no Developer Portal (mock sem pedido).
 * @see https://developer.ifood.com.br/pt-BR/docs/guides/modules/events/webhook-presence
 */
export function isIfoodOfficialWebhookKeepalive(body: unknown): boolean {
  const r = asRecord(body)
  if (!r) return false
  const code = (str(r.fullCode) || str(r.code)).toUpperCase()
  return code === 'KEEPALIVE'
}

/**
 * Evento de webhook oficial (sem corpo completo do pedido — só referência).
 * @see https://developer.ifood.com.br/pt-BR/docs/guides/modules/order/events
 */
export function parseOfficialIfoodWebhookEvent(body: unknown): {
  eventId: string
  orderId: string
  merchantId: string
  eventCode: string
} | null {
  const r = asRecord(body)
  if (!r) return null
  const orderId = str(r.orderId)
  const merchantId = str(r.merchantId)
  const eventId = str(r.id)
  const code = str(r.fullCode) || str(r.code)
  if (!orderId || !merchantId || !eventId || !code) return null
  if (Array.isArray(r.items)) return null
  return { eventId, orderId, merchantId, eventCode: code }
}
