import { createHmac, timingSafeEqual } from 'crypto'

/**
 * Valida header X-IFood-Signature (HMAC-SHA256 hex do body bruto com client_secret).
 * @see https://developer.ifood.com.br/pt-BR/docs/guides/modules/events/webhook-signature
 */
export function verifyIfoodWebhookSignature(args: {
  clientSecret: string
  rawBodyUtf8: string
  signatureHeader: string | null
}): boolean {
  const sig = (args.signatureHeader || '').trim().toLowerCase()
  if (!sig) return false
  const expected = createHmac('sha256', args.clientSecret).update(args.rawBodyUtf8, 'utf8').digest('hex')
  try {
    return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(sig, 'utf8'))
  } catch {
    return false
  }
}
