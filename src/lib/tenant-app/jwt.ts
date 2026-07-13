import { createHmac, timingSafeEqual } from 'node:crypto'

const TYP = 'tenant_app'

function base64urlEncode(input: string | Buffer): string {
  return Buffer.from(typeof input === 'string' ? input : input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function base64urlDecodeToString(segment: string): string {
  const pad = segment.length % 4 === 0 ? '' : '='.repeat(4 - (segment.length % 4))
  const b64 = segment.replace(/-/g, '+').replace(/_/g, '/') + pad
  return Buffer.from(b64, 'base64').toString('utf8')
}

export type TenantAppJwtPayload = {
  sub: string
  tid: string
  role: string
  typ: typeof TYP
  iat: number
  exp: number
}

export function signTenantAppJwt(input: {
  userId: string
  tenantId: string
  role: string
  secret: string
  /** segundos a partir de agora */
  ttlSeconds?: number
}): string {
  const ttl = input.ttlSeconds ?? 60 * 60 * 24 * 7
  const now = Math.floor(Date.now() / 1000)
  const payload: TenantAppJwtPayload = {
    sub: input.userId,
    tid: input.tenantId,
    role: input.role,
    typ: TYP,
    iat: now,
    exp: now + ttl,
  }
  const header = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = base64urlEncode(JSON.stringify(payload))
  const data = `${header}.${body}`
  const sig = base64urlEncode(createHmac('sha256', input.secret).update(data).digest())
  return `${data}.${sig}`
}

export function verifyTenantAppJwt(token: string, secret: string): TenantAppJwtPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [h, p, s] = parts
    const data = `${h}.${p}`
    const expected = base64urlEncode(createHmac('sha256', secret).update(data).digest())
    const a = Buffer.from(expected)
    const b = Buffer.from(s)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    const payload = JSON.parse(base64urlDecodeToString(p)) as TenantAppJwtPayload
    if (payload.typ !== TYP || !payload.sub || !payload.tid || !payload.role) return null
    const now = Math.floor(Date.now() / 1000)
    if (typeof payload.exp !== 'number' || payload.exp < now) return null
    return payload
  } catch {
    return null
  }
}
