import { createHash, randomInt, randomUUID } from 'crypto'

type CodeSession = {
  userId: string
  codeHash: string
  expiresAt: number
  attempts: number
  verifiedAt: number | null
  resendAvailableAt: number
}

type ResetSession = {
  userId: string
  expiresAt: number
}

const TTL_MS = 10 * 60 * 1000
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000
const RESEND_COOLDOWN_MS = 45 * 1000
const MAX_ATTEMPTS = 5

const codeSessions = new Map<string, CodeSession>()
const resetTokens = new Map<string, ResetSession>()

function hashCode(sessionKey: string, code: string): string {
  return createHash('sha256').update(`tenant-pwd-reset:${sessionKey}:${code}`).digest('hex')
}

function cleanup() {
  const now = Date.now()
  for (const [k, s] of codeSessions.entries()) {
    if (s.expiresAt <= now) codeSessions.delete(k)
  }
  for (const [k, s] of resetTokens.entries()) {
    if (s.expiresAt <= now) resetTokens.delete(k)
  }
}

export function tenantPasswordResetSessionKey(email: string, userId: string): string {
  return `${String(email || '').trim().toLowerCase()}::${userId}`
}

export function createTenantPasswordResetCode(sessionKey: string, userId: string) {
  cleanup()
  const now = Date.now()
  const current = codeSessions.get(sessionKey)
  if (current && current.resendAvailableAt > now) {
    return {
      ok: false as const,
      retryAfterMs: current.resendAvailableAt - now,
      error: 'Aguarde alguns segundos para solicitar um novo código.',
    }
  }

  const code = String(randomInt(100000, 1000000))
  const session: CodeSession = {
    userId,
    codeHash: hashCode(sessionKey, code),
    expiresAt: now + TTL_MS,
    attempts: 0,
    verifiedAt: null,
    resendAvailableAt: now + RESEND_COOLDOWN_MS,
  }
  codeSessions.set(sessionKey, session)
  return {
    ok: true as const,
    code,
    expiresInSec: Math.floor(TTL_MS / 1000),
  }
}

export function verifyTenantPasswordResetCode(sessionKey: string, code: string) {
  cleanup()
  const now = Date.now()
  const session = codeSessions.get(sessionKey)
  if (!session || session.expiresAt <= now) {
    return { ok: false as const, error: 'Código expirado. Solicite um novo código.' }
  }
  if (session.attempts >= MAX_ATTEMPTS) {
    return { ok: false as const, error: 'Muitas tentativas inválidas. Solicite um novo código.' }
  }
  if (session.codeHash !== hashCode(sessionKey, code)) {
    session.attempts += 1
    codeSessions.set(sessionKey, session)
    return { ok: false as const, error: 'Código inválido.' }
  }

  session.verifiedAt = now
  codeSessions.set(sessionKey, session)

  const resetToken = randomUUID()
  resetTokens.set(resetToken, {
    userId: session.userId,
    expiresAt: now + RESET_TOKEN_TTL_MS,
  })

  codeSessions.delete(sessionKey)

  return { ok: true as const, resetToken }
}

export function abortTenantPasswordResetSession(sessionKey: string) {
  codeSessions.delete(sessionKey)
}

export function consumeTenantPasswordResetToken(resetToken: string): { userId: string } | null {
  cleanup()
  const s = resetTokens.get(resetToken)
  if (!s || s.expiresAt <= Date.now()) {
    if (s) resetTokens.delete(resetToken)
    return null
  }
  resetTokens.delete(resetToken)
  return { userId: s.userId }
}
