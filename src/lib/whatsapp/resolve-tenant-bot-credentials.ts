/**
 * Deriva clientId e API key a partir das colunas do tenant.
 *
 * Casos:
 * - Colunas separadas: clientId + token sem ":" → usa como estão.
 * - Só token no formato `clientId:apiKey` (primeiro ":") quando clientId no DB está vazio.
 * - Token no formato `clientIdDoDb:apiKey` quando o DB já tem o mesmo clientId (evita split errado se a chave tiver ":").
 */
export function resolveTenantWhatsAppBotCredentials(
  clientIdDb: string | null | undefined,
  botTokenDb: string | null | undefined
): { clientId: string; apiKey: string } | null {
  const cid = String(clientIdDb ?? '').trim()
  const raw = String(botTokenDb ?? '').trim()
  if (!raw) return null

  if (cid) {
    const prefix = `${cid}:`
    if (raw.startsWith(prefix) && raw.length > prefix.length) {
      const apiKey = raw.slice(prefix.length)
      if (!apiKey.trim()) return null
      return { clientId: cid, apiKey }
    }
    return { clientId: cid, apiKey: raw }
  }

  const colonIdx = raw.indexOf(':')
  if (colonIdx <= 0 || colonIdx >= raw.length - 1) return null
  const left = raw.slice(0, colonIdx).trim()
  const right = raw.slice(colonIdx + 1).trim()
  if (!left || !right) return null
  return { clientId: left, apiKey: right }
}

/** Resposta de POST /api/v1/integration/client — nomes de campo podem variar entre versões do bot. */
export function extractBotClientCreatePayload(
  data: Record<string, unknown> | null | undefined
): { id: string; apiKey: string } | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const id = String(d.id ?? d.clientId ?? '').trim()
  const apiKey = String(
    d.apiKey ?? d.token ?? d.api_token ?? d.secret ?? d.secretKey ?? ''
  ).trim()
  if (!id || !apiKey) return null
  return { id, apiKey }
}
