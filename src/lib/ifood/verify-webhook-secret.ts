import { timingSafeEqual } from 'crypto'

/**
 * Compara segredo enviado no header com o armazenado (tempo constante).
 */
export function verifyIfoodWebhookSecret(headerValue: string | null, storedSecret: string | null): boolean {
  if (!storedSecret?.trim() || !headerValue?.trim()) {
    return false
  }
  const a = Buffer.from(headerValue.trim(), 'utf8')
  const b = Buffer.from(storedSecret.trim(), 'utf8')
  if (a.length !== b.length) {
    return false
  }
  try {
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export function extractIfoodWebhookSecretFromRequest(request: Request): string | null {
  const direct =
    request.headers.get('x-ifood-webhook-secret') ??
    request.headers.get('x-idelivery-ifood-secret') ??
    request.headers.get('x-webhook-secret')
  if (direct?.trim()) return direct.trim()
  const auth = request.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) {
    return auth.slice(7).trim() || null
  }
  return null
}
