import { DOMAINS } from '@/lib/constants/domains'
import { resolveEvolutionServerUrlForApiCalls } from '@/lib/whatsapp/resolve-evolution-server-url'

/** URL base do servidor Evolution (ex.: https://evo.seudominio.com) */
export function getEvolutionServerBaseUrl(): string {
  return (process.env.WHATSAPP_EVOLUTION_URL || '').trim().replace(/\/$/, '')
}

/** API key global configurada no servidor Evolution (header `apikey`). */
export function getEvolutionServerApiKey(): string {
  return (process.env.WHATSAPP_EVOLUTION_API_KEY || '').trim()
}

/**
 * URL pública do webhook iDelivery recebido pela Evolution ao criar instância.
 * Sobrescreva com `WHATSAPP_EVOLUTION_WEBHOOK_URL` se necessário (ex.: túnel em dev).
 */
export function getEvolutionDefaultWebhookUrl(): string {
  const w = process.env.WHATSAPP_EVOLUTION_WEBHOOK_URL?.trim()
  if (w) return w.replace(/\/$/, '')
  const proto = process.env.WHATSAPP_EVOLUTION_WEBHOOK_USE_HTTP === '1' ? 'http' : 'https'
  return `${proto}://${DOMAINS.APP}/api/whatsapp/webhook`
}

export function assertEvolutionServerConfigured(): void {
  if (!getEvolutionServerBaseUrl()) {
    throw new Error('WHATSAPP_EVOLUTION_URL não configurada (obrigatória com WHATSAPP_BACKEND=evolution).')
  }
  if (!getEvolutionServerApiKey()) {
    throw new Error('WHATSAPP_EVOLUTION_API_KEY não configurada (obrigatória com WHATSAPP_BACKEND=evolution).')
  }
}

/**
 * Base da Evolution para chamadas: usa URL “limpa” vinda do tenant (whatsappWebhookUrl)
 * quando parece HTTP; senão cai no env global.
 */
export function resolveEvolutionBaseUrl(tenantWebhookOrBase: string | null | undefined): string {
  return resolveEvolutionServerUrlForApiCalls(tenantWebhookOrBase)
}
