import { generateSecret, generateURI, verifySync } from 'otplib'

export function generateTotpSecret(): string {
  return generateSecret()
}

export function buildTotpAuthUri(input: { email: string; secret: string; issuer?: string }): string {
  const issuer = input.issuer ?? 'iDelivery Admin'
  return generateURI({
    issuer,
    label: input.email,
    secret: input.secret,
  })
}

/** Tolerância de ±1 janela de 30s (compatível com clock skew de dispositivos). */
const EPOCH_TOLERANCE_SEC = 30

export function verifyTotpToken(secret: string, token: string): boolean {
  const cleaned = String(token || '').replace(/\D/g, '')
  if (cleaned.length !== 6 || !secret) return false
  try {
    const result = verifySync({
      secret,
      token: cleaned,
      epochTolerance: EPOCH_TOLERANCE_SEC,
    })
    return result.valid === true
  } catch {
    return false
  }
}
