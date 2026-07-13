/**
 * Variáveis de ambiente iFood (plataforma).
 *
 * No portal iFood: webhook oficial só no app **centralizado**; OAuth por loja no **distribuído**.
 * Por isso o segredo da assinatura `X-IFood-Signature` pode ser o do app (C), enquanto
 * `IFOOD_CLIENT_ID` / `IFOOD_CLIENT_SECRET` seguem sendo os do app (D).
 */

/** App distribuído: OAuth (userCode, refresh, etc.). */
export function ifoodDistributedOAuthCreds(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.IFOOD_CLIENT_ID?.trim()
  const clientSecret = process.env.IFOOD_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return null
  return { clientId, clientSecret }
}

/**
 * Segredo HMAC do webhook (app que cadastrou a URL — em geral o centralizado).
 * Se `IFOOD_WEBHOOK_CLIENT_SECRET` não existir, usa `IFOOD_CLIENT_SECRET` (um app só).
 */
export function ifoodWebhookSigningSecret(): string | null {
  const dedicated = process.env.IFOOD_WEBHOOK_CLIENT_SECRET?.trim()
  if (dedicated) return dedicated
  return process.env.IFOOD_CLIENT_SECRET?.trim() || null
}
