import { createHmac, timingSafeEqual } from 'node:crypto'

const TYP = 'menu_customer'
const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 90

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

export type MenuCustomerJwtPayload = {
  tid: string
  ph: string
  did: string
  typ: typeof TYP
  iat: number
  exp: number
}

function resolveMenuCustomerJwtSecret(): string {
  return (
    process.env.MENU_CUSTOMER_SESSION_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    'menu-customer-session-fallback'
  )
}

export function signMenuCustomerJwt(input: {
  tenantId: string
  phone: string
  deviceIdHash: string
  ttlSeconds?: number
}): string {
  const secret = resolveMenuCustomerJwtSecret()
  const ttl = input.ttlSeconds ?? DEFAULT_TTL_SECONDS
  const now = Math.floor(Date.now() / 1000)
  const payload: MenuCustomerJwtPayload = {
    tid: input.tenantId,
    ph: input.phone,
    did: input.deviceIdHash,
    typ: TYP,
    iat: now,
    exp: now + ttl,
  }
  const header = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = base64urlEncode(JSON.stringify(payload))
  const data = `${header}.${body}`
  const sig = base64urlEncode(createHmac('sha256', secret).update(data).digest())
  return `${data}.${sig}`
}

export function verifyMenuCustomerJwt(token: string): MenuCustomerJwtPayload | null {
  try {
    const secret = resolveMenuCustomerJwtSecret()
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [h, p, s] = parts
    const data = `${h}.${p}`
    const expected = base64urlEncode(createHmac('sha256', secret).update(data).digest())
    const a = Buffer.from(expected)
    const b = Buffer.from(s)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    const payload = JSON.parse(base64urlDecodeToString(p)) as MenuCustomerJwtPayload
    if (payload.typ !== TYP || !payload.tid || !payload.ph || !payload.did) return null
    const now = Math.floor(Date.now() / 1000)
    if (typeof payload.exp !== 'number' || payload.exp < now) return null
    return payload
  } catch {
    return null
  }
}
