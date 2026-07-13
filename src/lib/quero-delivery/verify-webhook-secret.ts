import { timingSafeEqual } from 'crypto'

export function verifyQueroDeliveryWebhookSecret(headerValue: string | null, storedSecret: string | null): boolean {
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

export function extractQueroDeliveryWebhookSecretFromRequest(request: Request): string | null {
  const direct =
    request.headers.get('x-quero-webhook-secret') ??
    request.headers.get('x-querodelivery-webhook-secret') ??
    request.headers.get('x-idelivery-quero-secret') ??
    request.headers.get('x-webhook-secret')
  if (direct?.trim()) return direct.trim()
  const auth = request.headers.get('authorization')
  if (auth?.startsWith('Bearer ')) {
    return auth.slice(7).trim() || null
  }
  return null
}
