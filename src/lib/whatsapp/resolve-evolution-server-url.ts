import { getEvolutionServerBaseUrl } from '@/lib/whatsapp/evolution-config'

const FALLBACK_EVO_INTERNAL = 'http://127.0.0.1:8860'

/** URLs gravadas no tenant quando usavam whatsapp-bot-api / sales (portas 3002, 3300, bot.idelivery.app). */
const LEGACY_BOT_URL = /:3002(\/|$)|:3300(\/|$)|bot\.idelivery\.app|whatsapp-bot-api|\/api\/v1\/integration/i

export function isLegacyWhatsAppBotBaseUrl(url: string | null | undefined): boolean {
  const u = String(url || '').trim()
  if (!u) return false
  return LEGACY_BOT_URL.test(u)
}

/**
 * URL do servidor Evolution para chamadas server-side (sessão, QR, envio).
 * Ignora `whatsappWebhookUrl` legado no tenant — webhook público continua em WHATSAPP_EVOLUTION_WEBHOOK_URL.
 */
export function resolveEvolutionServerUrlForApiCalls(tenantStoredUrl?: string | null): string {
  const env = getEvolutionServerBaseUrl() || FALLBACK_EVO_INTERNAL
  const t = String(tenantStoredUrl || '')
    .trim()
    .replace(/\/$/, '')
    .replace(/\/api\/v1.*$/i, '')
    .replace(/\/webhook.*$/i, '')
    .replace(/\/manager.*$/i, '')

  if (t && (t.startsWith('http://') || t.startsWith('https://')) && !isLegacyWhatsAppBotBaseUrl(t)) {
    if (t.includes(':8860') || t.includes('evolution')) return t
    // Outra base HTTP explícita não legada (ex.: Evolution em outro host)
    return t
  }
  return env
}
