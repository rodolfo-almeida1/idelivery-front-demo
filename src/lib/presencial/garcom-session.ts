import { createHmac, timingSafeEqual } from 'node:crypto'
import type { NextResponse } from 'next/server'

export const GARCOM_SESSION_COOKIE = 'presencial_garcom'

const TTL_MS = 7 * 24 * 60 * 60 * 1000

function getSecret(): string {
  const s = process.env.GARCOM_SESSION_SECRET || process.env.NEXTAUTH_SECRET
  if (!s) {
    throw new Error('Defina NEXTAUTH_SECRET ou GARCOM_SESSION_SECRET para sessão do garçom')
  }
  return s
}

function signPayload(payloadB64: string): string {
  return createHmac('sha256', getSecret()).update(payloadB64).digest('base64url')
}

export type GarcomSessionPayload = { tenantId: string; waiterId: string; exp: number }

export function createGarcomSessionToken(tenantId: string, waiterId: string): string {
  const exp = Date.now() + TTL_MS
  const body: GarcomSessionPayload = { tenantId, waiterId, exp }
  const payloadB64 = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url')
  const sig = signPayload(payloadB64)
  return `${payloadB64}.${sig}`
}

export function verifyGarcomSessionToken(token: string): GarcomSessionPayload | null {
  try {
    const dot = token.indexOf('.')
    if (dot < 1) return null
    const payloadB64 = token.slice(0, dot)
    const sig = token.slice(dot + 1)
    const expected = signPayload(payloadB64)
    const a = Buffer.from(sig, 'utf8')
    const b = Buffer.from(expected, 'utf8')
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    const raw = Buffer.from(payloadB64, 'base64url').toString('utf8')
    const parsed = JSON.parse(raw) as GarcomSessionPayload
    if (
      typeof parsed.tenantId !== 'string' ||
      typeof parsed.waiterId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null
    }
    if (parsed.exp < Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

export function appendGarcomSessionCookie(res: NextResponse, token: string) {
  const secure = process.env.NODE_ENV === 'production'
  res.cookies.set(GARCOM_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: Math.floor(TTL_MS / 1000),
  })
}

export function clearGarcomSessionCookie(res: NextResponse) {
  const secure = process.env.NODE_ENV === 'production'
  res.cookies.set(GARCOM_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 0,
  })
}
