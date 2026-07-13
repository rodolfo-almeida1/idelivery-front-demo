import { createSign } from 'crypto'

type FcmResult = { ok: boolean; skipped?: boolean }

let cachedAccessToken: { token: string; expAt: number } | null = null

function base64Url(input: string | Buffer) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

function getServiceAccount() {
  const rawB64 = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_B64?.trim()
  const raw =
    rawB64 && rawB64.length > 20
      ? Buffer.from(rawB64, 'base64').toString('utf8')
      : process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as {
      client_email?: string
      private_key?: string
      project_id?: string
    }
    if (!parsed.client_email || !parsed.private_key) return null
    return parsed
  } catch {
    return null
  }
}

async function getGoogleAccessTokenFromServiceAccount(): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000)
  if (cachedAccessToken && cachedAccessToken.expAt - 60 > now) {
    return cachedAccessToken.token
  }

  const sa = getServiceAccount()
  if (!sa) return null

  const header = { alg: 'RS256', typ: 'JWT' }
  const claimSet = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }

  const unsigned = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(claimSet))}`
  const signer = createSign('RSA-SHA256')
  signer.update(unsigned)
  signer.end()
  const signature = signer.sign(sa.private_key as string)
  const assertion = `${unsigned}.${base64Url(signature)}`

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })

  if (!tokenRes.ok) {
    const errTxt = await tokenRes.text().catch(() => '')
    console.error('[fcm-v1] oauth token error', tokenRes.status, errTxt)
    return null
  }

  const payload = (await tokenRes.json()) as { access_token?: string; expires_in?: number }
  if (!payload.access_token) return null
  cachedAccessToken = {
    token: payload.access_token,
    expAt: now + (payload.expires_in || 3600),
  }
  return payload.access_token
}

async function sendFcmV1ToToken(
  token: string,
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<FcmResult> {
  const sa = getServiceAccount()
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || sa?.project_id
  if (!projectId || !sa) return { ok: false, skipped: true }

  const accessToken = await getGoogleAccessTokenFromServiceAccount()
  if (!accessToken) return { ok: false, skipped: true }

  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      message: {
        token,
        notification: { title, body },
        data: data ?? {},
        apns: {
          payload: {
            aps: {
              sound: 'default',
              contentAvailable: true,
            },
          },
        },
        android: {
          priority: 'high',
          notification: { sound: 'default' },
        },
      },
    }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    console.error('[fcm-v1] erro', res.status, text)
    return { ok: false }
  }
  return { ok: true }
}

async function sendFcmLegacyHttpToToken(
  token: string,
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<FcmResult> {
  const key = process.env.FCM_SERVER_KEY?.trim()
  if (!key || !token) {
    return { ok: false, skipped: true }
  }

  const res = await fetch('https://fcm.googleapis.com/fcm/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `key=${key}`,
    },
    body: JSON.stringify({
      to: token,
      notification: {
        title,
        body,
        sound: 'default',
      },
      data: data ?? {},
      priority: 'high',
    }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    console.error('[fcm-legacy] erro', res.status, text)
    return { ok: false }
  }
  return { ok: true }
}

/**
 * Envio push para token de entregador.
 * Ordem de tentativa:
 * 1) FCM HTTP v1 (FIREBASE_SERVICE_ACCOUNT_JSON + FIREBASE_PROJECT_ID)
 * 2) FCM legado (FCM_SERVER_KEY), se existir
 */
export async function sendFcmLegacyToToken(
  token: string,
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<FcmResult> {
  if (!token) return { ok: false, skipped: true }
  try {
    const v1 = await sendFcmV1ToToken(token, title, body, data)
    if (v1.ok) return v1
    if (!v1.skipped) return v1

    return await sendFcmLegacyHttpToToken(token, title, body, data)
  } catch (e) {
    console.error('[fcm] send error', e)
    return { ok: false }
  }
}
