import { createHash, randomInt, randomUUID } from 'crypto'

type VerificationSession = {
  phone: string
  codeHash: string
  expiresAt: number
  attempts: number
  verifiedAt: number | null
  verificationToken: string | null
  resendAvailableAt: number
}

const TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 45 * 1000
const MAX_ATTEMPTS = 5

const sessions = new Map<string, VerificationSession>()
const tokenToPhone = new Map<string, string>()

function hashCode(code: string): string {
  return createHash('sha256').update(`signup-whatsapp:${code}`).digest('hex')
}

function cleanupExpiredSessions() {
  const now = Date.now()
  for (const [phone, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(phone)
      if (session.verificationToken) tokenToPhone.delete(session.verificationToken)
    }
  }
}

export function createSignupWhatsAppCode(phone: string) {
  cleanupExpiredSessions()
  const now = Date.now()
  const current = sessions.get(phone)
  if (current && current.resendAvailableAt > now) {
    return {
      ok: false as const,
      retryAfterMs: current.resendAvailableAt - now,
      error: 'Aguarde alguns segundos para solicitar um novo código.',
    }
  }

  const code = String(randomInt(100000, 1000000))
  const session: VerificationSession = {
    phone,
    codeHash: hashCode(code),
    expiresAt: now + TTL_MS,
    attempts: 0,
    verifiedAt: null,
    verificationToken: null,
    resendAvailableAt: now + RESEND_COOLDOWN_MS,
  }
  sessions.set(phone, session)
  return {
    ok: true as const,
    code,
    expiresInSec: Math.floor(TTL_MS / 1000),
  }
}

export function verifySignupWhatsAppCode(phone: string, code: string) {
  cleanupExpiredSessions()
  const now = Date.now()
  const session = sessions.get(phone)
  if (!session || session.expiresAt <= now) {
    return { ok: false as const, error: 'Código expirado. Solicite um novo código.' }
  }
  if (session.attempts >= MAX_ATTEMPTS) {
    return { ok: false as const, error: 'Muitas tentativas inválidas. Solicite um novo código.' }
  }
  if (session.codeHash !== hashCode(code)) {
    session.attempts += 1
    sessions.set(phone, session)
    return { ok: false as const, error: 'Código inválido.' }
  }

  const token = randomUUID()
  session.verifiedAt = now
  session.verificationToken = token
  sessions.set(phone, session)
  tokenToPhone.set(token, phone)
  return { ok: true as const, verificationToken: token }
}

export function consumeSignupWhatsAppVerification(phone: string, verificationToken: string) {
  cleanupExpiredSessions()
  const boundPhone = tokenToPhone.get(verificationToken)
  if (!boundPhone || boundPhone !== phone) return false
  const session = sessions.get(phone)
  if (!session || session.verificationToken !== verificationToken || !session.verifiedAt) return false
  if (session.expiresAt <= Date.now()) return false

  sessions.delete(phone)
  tokenToPhone.delete(verificationToken)
  return true
}
