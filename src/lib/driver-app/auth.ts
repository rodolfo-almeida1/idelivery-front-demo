import crypto from 'crypto'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

const DRIVER_APP_COOKIE = 'driver_app_session'
const SESSION_TTL_SECONDS = Number(process.env.DRIVER_APP_SESSION_TTL_SECONDS || 60 * 60 * 12) // 12h

type DriverCookiePayload = {
  driverId: string
  tenantId: string
  iat: number
  exp: number
  uaHash: string
}

/** Token para app nativo (`Authorization: Bearer`). */
export type DriverBearerPayload = {
  mode: 'store' | 'pool'
  driverId?: string
  tenantId?: string
  driverAccountId?: string
  exp: number
}

export type DriverSession =
  | { mode: 'store'; driverId: string; tenantId: string }
  | { mode: 'pool'; driverAccountId: string }

function getSessionSecret() {
  return (
    process.env.DRIVER_APP_SESSION_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'idelivery-driver-fallback-secret'
  )
}

function base64Url(input: string) {
  return Buffer.from(input).toString('base64url')
}

function signEncodedPayload(encodedPayload: string) {
  return crypto.createHmac('sha256', getSessionSecret()).update(encodedPayload).digest('base64url')
}

function signCookiePayload(payload: DriverCookiePayload) {
  const encodedPayload = base64Url(JSON.stringify(payload))
  return `${encodedPayload}.${signEncodedPayload(encodedPayload)}`
}

function requestUserAgentHash(request: NextRequest) {
  const ua = request.headers.get('user-agent') || 'unknown'
  return crypto.createHash('sha256').update(ua).digest('base64url')
}

function decodeCookieToken(token: string): DriverCookiePayload | null {
  const [encodedPayload, signature] = token.split('.')
  if (!encodedPayload || !signature) return null
  if (signEncodedPayload(encodedPayload) !== signature) return null
  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as DriverCookiePayload
    if (!payload.driverId || !payload.tenantId || !payload.exp) return null
    if (Date.now() > payload.exp * 1000) return null
    return payload
  } catch {
    return null
  }
}

export function createDriverSessionToken(driverId: string, tenantId: string): string {
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000
  const body: DriverBearerPayload = { mode: 'store', driverId, tenantId, exp }
  const payloadB64 = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url')
  return `${payloadB64}.${signEncodedPayload(payloadB64)}`
}

export function createPoolSessionToken(driverAccountId: string): string {
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000
  const body: DriverBearerPayload = { mode: 'pool', driverAccountId, exp }
  const payloadB64 = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url')
  return `${payloadB64}.${signEncodedPayload(payloadB64)}`
}

export function verifyDriverSessionToken(token: string): DriverBearerPayload | null {
  try {
    const dot = token.indexOf('.')
    if (dot < 1) return null
    const payloadB64 = token.slice(0, dot)
    const sig = token.slice(dot + 1)
    if (signEncodedPayload(payloadB64) !== sig) return null
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as DriverBearerPayload & { driverId?: string; tenantId?: string }
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null

    if (parsed.mode === 'pool' && typeof parsed.driverAccountId === 'string') {
      return parsed
    }
    if (typeof parsed.driverId === 'string' && typeof parsed.tenantId === 'string') {
      return {
        mode: 'store',
        driverId: parsed.driverId,
        tenantId: parsed.tenantId,
        exp: parsed.exp,
      }
    }
    return null
  } catch {
    return null
  }
}

function bearerToSession(bearer: DriverBearerPayload): DriverSession | null {
  if (bearer.mode === 'pool' && bearer.driverAccountId) {
    return { mode: 'pool', driverAccountId: bearer.driverAccountId }
  }
  if (bearer.mode === 'store' && bearer.driverId && bearer.tenantId) {
    return { mode: 'store', driverId: bearer.driverId, tenantId: bearer.tenantId }
  }
  return null
}

/** Cookie (legado WebView) ou `Authorization: Bearer` (React Native). */
export function readDriverSessionToken(request: NextRequest): string | null {
  const cookie = request.cookies.get(DRIVER_APP_COOKIE)?.value?.trim()
  if (cookie) return cookie
  const auth = request.headers.get('authorization')?.trim()
  if (auth?.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim()
    return token || null
  }
  return null
}

export function issueDriverSessionCookie(response: NextResponse, driverId: string, tenantId: string) {
  const payload: DriverCookiePayload = {
    driverId,
    tenantId,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    uaHash: 'unknown',
  }
  response.cookies.set(DRIVER_APP_COOKIE, signCookiePayload(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function issueDriverSessionCookieForRequest(
  request: NextRequest,
  response: NextResponse,
  driverId: string,
  tenantId: string
) {
  const now = Math.floor(Date.now() / 1000)
  const payload: DriverCookiePayload = {
    driverId,
    tenantId,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
    uaHash: requestUserAgentHash(request),
  }
  response.cookies.set(DRIVER_APP_COOKIE, signCookiePayload(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function clearDriverSessionCookie(response: NextResponse) {
  response.cookies.set(DRIVER_APP_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export function getDriverSessionFromRequest(request: NextRequest): DriverSession | null {
  const raw = readDriverSessionToken(request)
  if (!raw) return null

  const bearer = verifyDriverSessionToken(raw)
  if (bearer) return bearerToSession(bearer)

  const cookie = decodeCookieToken(raw)
  if (!cookie) return null
  if (cookie.uaHash !== requestUserAgentHash(request)) return null
  return { mode: 'store', driverId: cookie.driverId, tenantId: cookie.tenantId }
}

export function driverAccessEmail(tenantId: string, driverId: string) {
  return `driver.${tenantId}.${driverId}@idelivery.app`
}
