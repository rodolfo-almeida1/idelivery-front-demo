const USER_CODE_URL = 'https://merchant-api.ifood.com.br/authentication/v1.0/oauth/userCode'
const TOKEN_URL = 'https://merchant-api.ifood.com.br/authentication/v1.0/oauth/token'
const MERCHANTS_URL = 'https://merchant-api.ifood.com.br/merchant/v1.0/merchants'
const ORDER_GET_URL = (orderId: string) =>
  `https://merchant-api.ifood.com.br/order/v1.0/orders/${encodeURIComponent(orderId)}`

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

export type IfoodUserCodeResponse = {
  userCode: string
  authorizationCodeVerifier: string
  verificationUrl: string
  verificationUrlComplete: string
  expiresIn: number
}

export async function requestIfoodUserCode(clientId: string): Promise<IfoodUserCodeResponse> {
  const res = await fetch(USER_CODE_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ clientId }).toString(),
  })
  const json = (await res.json().catch(() => null)) as unknown
  if (!res.ok) {
    const msg = typeof json === 'object' && json && 'message' in json ? String((json as any).message) : res.statusText
    throw new Error(msg || `userCode HTTP ${res.status}`)
  }
  const root = asRecord(json) ?? asRecord((json as any)?.data) ?? {}
  const userCode = String(root.userCode ?? '').trim()
  const authorizationCodeVerifier = String(root.authorizationCodeVerifier ?? '').trim()
  const verificationUrl = String(root.verificationUrl ?? '').trim()
  const verificationUrlComplete = String(root.verificationUrlComplete ?? '').trim()
  const expiresIn = typeof root.expiresIn === 'number' ? root.expiresIn : Number(root.expiresIn) || 600
  if (!userCode || !authorizationCodeVerifier) {
    throw new Error('Resposta userCode inválida da API iFood')
  }
  return {
    userCode,
    authorizationCodeVerifier,
    verificationUrl: verificationUrl || 'https://portal.ifood.com.br/apps/code',
    verificationUrlComplete:
      verificationUrlComplete ||
      `https://portal.ifood.com.br/apps/code?c=${encodeURIComponent(userCode)}`,
    expiresIn,
  }
}

export type IfoodTokenBundle = {
  accessToken: string
  refreshToken: string | null
  expiresAt: Date
}

export async function exchangeIfoodAuthorizationCode(args: {
  clientId: string
  clientSecret: string
  authorizationCode: string
  authorizationCodeVerifier: string
}): Promise<IfoodTokenBundle> {
  const body = new URLSearchParams()
  body.set('grantType', 'authorization_code')
  body.set('clientId', args.clientId)
  body.set('clientSecret', args.clientSecret)
  body.set('authorizationCode', args.authorizationCode.trim())
  body.set('authorizationCodeVerifier', args.authorizationCodeVerifier)

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok) {
    const msg = json && typeof json.message === 'string' ? json.message : `token HTTP ${res.status}`
    throw new Error(msg)
  }
  const accessToken = String(json?.accessToken ?? json?.access_token ?? '').trim()
  const refreshTokenRaw = json?.refreshToken ?? json?.refresh_token
  const refreshToken = refreshTokenRaw == null ? null : String(refreshTokenRaw).trim() || null
  const expiresIn = typeof json?.expiresIn === 'number' ? json.expiresIn : Number(json?.expires_in) || 21_600
  if (!accessToken) throw new Error('Token de acesso ausente na resposta iFood')
  const expiresAt = new Date(Date.now() + Math.max(60, expiresIn) * 1000)
  return { accessToken, refreshToken, expiresAt }
}

export async function refreshIfoodAccessToken(args: {
  clientId: string
  clientSecret: string
  refreshToken: string
}): Promise<IfoodTokenBundle> {
  const body = new URLSearchParams()
  body.set('grantType', 'refresh_token')
  body.set('clientId', args.clientId)
  body.set('clientSecret', args.clientSecret)
  body.set('refreshToken', args.refreshToken.trim())

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!res.ok) {
    const msg = json && typeof json.message === 'string' ? json.message : `refresh HTTP ${res.status}`
    throw new Error(msg)
  }
  const accessToken = String(json?.accessToken ?? json?.access_token ?? '').trim()
  const refreshTokenRaw = json?.refreshToken ?? json?.refresh_token
  const refreshToken = refreshTokenRaw == null ? args.refreshToken : String(refreshTokenRaw).trim() || args.refreshToken
  const expiresIn = typeof json?.expiresIn === 'number' ? json.expiresIn : Number(json?.expires_in) || 21_600
  if (!accessToken) throw new Error('Token de acesso ausente no refresh iFood')
  const expiresAt = new Date(Date.now() + Math.max(60, expiresIn) * 1000)
  return { accessToken, refreshToken, expiresAt }
}

export async function listIfoodMerchantIds(accessToken: string): Promise<string[]> {
  const res = await fetch(MERCHANTS_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    cache: 'no-store',
  })
  if (!res.ok) return []
  const json = (await res.json().catch(() => null)) as unknown
  if (Array.isArray(json)) {
    return json.map((m) => String((m as any)?.id ?? '').trim()).filter(Boolean)
  }
  const r = asRecord(json)
  const arr = r?.content ?? r?.merchants ?? r?.data
  if (!Array.isArray(arr)) return []
  return arr.map((m) => String((m as any)?.id ?? '').trim()).filter(Boolean)
}

export async function fetchIfoodOrderJson(orderId: string, accessToken: string): Promise<unknown> {
  const res = await fetch(ORDER_GET_URL(orderId), {
    headers: { Authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    cache: 'no-store',
  })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    throw new Error(`Pedido iFood ${res.status}: ${t.slice(0, 200)}`)
  }
  return res.json()
}
