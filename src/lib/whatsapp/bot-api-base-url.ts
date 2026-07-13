import { resolveEvolutionServerUrlForApiCalls } from '@/lib/whatsapp/resolve-evolution-server-url'

/** @deprecated Use resolveEvolutionServerUrlForApiCalls — mantido para imports existentes. */
export function getWhatsAppBotInternalBaseUrl(): string {
  return resolveEvolutionServerUrlForApiCalls(null)
}

export function getWhatsAppSalesBotInternalBaseUrl(): string {
  return getWhatsAppBotInternalBaseUrl()
}

export function resolveBotApiUrlForServerCalls(webhookDerivedUrl: string | null | undefined): string {
  return resolveEvolutionServerUrlForApiCalls(webhookDerivedUrl)
}
