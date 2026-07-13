import { createHash, randomInt, randomUUID } from 'crypto'

type VerificationSession = {
  email: string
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
const tokenToEmail = new Map<string, string>()

export function normalizeSignupEmail(value: string): string {
  return String(value || '').trim().toLowerCase()
}

function hashCode(code: string): string {
  return createHash('sha256').update(`signup-email:${code}`).digest('hex')
}

function cleanupExpiredSessions() {
  const now = Date.now()
  for (const [email, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(email)
      if (session.verificationToken) tokenToEmail.delete(session.verificationToken)
    }
  }
}

export function createSignupEmailCode(email: string) {
  cleanupExpiredSessions()
  const now = Date.now()
  const current = sessions.get(email)
  if (current && current.resendAvailableAt > now) {
    return {
      ok: false as const,
      retryAfterMs: current.resendAvailableAt - now,
      error: 'Aguarde alguns segundos para solicitar um novo código.',
    }
  }

  const code = String(randomInt(100000, 1000000))
  const session: VerificationSession = {
    email,
    codeHash: hashCode(code),
    expiresAt: now + TTL_MS,
    attempts: 0,
    verifiedAt: null,
    verificationToken: null,
    resendAvailableAt: now + RESEND_COOLDOWN_MS,
  }
  sessions.set(email, session)
  return {
    ok: true as const,
    code,
    expiresInSec: Math.floor(TTL_MS / 1000),
  }
}

export function verifySignupEmailCode(email: string, code: string) {
  cleanupExpiredSessions()
  const now = Date.now()
  const session = sessions.get(email)
  if (!session || session.expiresAt <= now) {
    return { ok: false as const, error: 'Código expirado. Solicite um novo código.' }
  }
  if (session.attempts >= MAX_ATTEMPTS) {
    return { ok: false as const, error: 'Muitas tentativas inválidas. Solicite um novo código.' }
  }
  if (session.codeHash !== hashCode(code)) {
    session.attempts += 1
    sessions.set(email, session)
    return { ok: false as const, error: 'Código inválido.' }
  }

  const token = randomUUID()
  session.verifiedAt = now
  session.verificationToken = token
  sessions.set(email, session)
  tokenToEmail.set(token, email)
  return { ok: true as const, verificationToken: token }
}

/** Remove sessão pendente (ex.: falha ao enviar e-mail). */
export function abortSignupEmailSession(email: string) {
  const s = sessions.get(email)
  if (s?.verificationToken) tokenToEmail.delete(s.verificationToken)
  sessions.delete(email)
}

export function consumeSignupEmailVerification(email: string, verificationToken: string) {
  cleanupExpiredSessions()
  const bound = tokenToEmail.get(verificationToken)
  if (!bound || bound !== email) return false
  const session = sessions.get(email)
  if (!session || session.verificationToken !== verificationToken || !session.verifiedAt) return false
  if (session.expiresAt <= Date.now()) return false

  sessions.delete(email)
  tokenToEmail.delete(verificationToken)
  return true
}
