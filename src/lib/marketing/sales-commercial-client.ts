import type { SalesWhatsAppIntegration } from '@/lib/marketing/sales-whatsapp'

/** Evolution envia `instance` como clientId; aceita também sessionId legado. */
export function isSalesCommercialWebhookClient(
  webhookClientId: string,
  integration: Pick<SalesWhatsAppIntegration, 'clientId' | 'sessionId'>
): boolean {
  const incoming = String(webhookClientId || '').trim()
  if (!incoming) return false
  const norm = (v: string | null | undefined) => String(v || '').trim().toLowerCase()
  const inc = norm(incoming)
  const ids = [integration.clientId, integration.sessionId].map(norm).filter(Boolean)
  return ids.some((id) => id === inc)
}
