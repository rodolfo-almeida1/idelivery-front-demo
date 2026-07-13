/**
 * Sessões WhatsApp via Evolution API v2 (WHATSAPP-BAILEYS).
 * Uma instância Evolution = um `whatsappClientId` (instanceName).
 * `sessionId` no painel = mesmo `clientId` (uma sessão por instância).
 */
import { randomUUID } from 'crypto'
import {
  assertEvolutionServerConfigured,
  getEvolutionDefaultWebhookUrl,
  getEvolutionServerApiKey,
  resolveEvolutionBaseUrl,
} from '@/lib/whatsapp/evolution-config'
import { whatsappBotCircuitBreaker } from '@/lib/resilience/circuit-breaker'
import { retryNetworkOperation } from '@/lib/resilience/retry'
import { logger } from '@/lib/monitoring/logger'

type EvoSessionRow = {
  sessionId: string
  status: 'QR_CODE_PENDING' | 'CONNECTING' | 'AUTHENTICATED' | 'READY' | 'DISCONNECTED' | 'FAILED'
  message?: string
  qrCode?: string
}

function evoHeaders(): Headers {
  const h = new Headers()
  h.set('apikey', getEvolutionServerApiKey())
  h.set('Content-Type', 'application/json')
  return h
}

function mapConnectionState(raw: string): EvoSessionRow['status'] {
  const s = String(raw || '').toLowerCase()
  if (s === 'open') return 'READY'
  // Evolution/Baileys: "connecting" = aguardando escaneamento do QR (não "conectando ao servidor")
  if (s === 'connecting') return 'QR_CODE_PENDING'
  if (s === 'close' || s === 'closed') return 'DISCONNECTED'
  return 'QR_CODE_PENDING'
}

function withOptionalTimeout(signal: AbortSignal | undefined, ms: number): AbortSignal {
  return signal ?? AbortSignal.timeout(ms)
}

/**
 * Garante que a instância exista no servidor Evolution (ex.: primeiro connect após provisionar só o UUID no iDelivery).
 */
async function ensureEvolutionInstanceExists(
  base: string,
  instanceName: string,
  signal?: AbortSignal
): Promise<{ ok: boolean; error?: string }> {
  const webhookUrl = getEvolutionDefaultWebhookUrl()
  const body = {
    instanceName,
    integration: 'WHATSAPP-BAILEYS',
    qrcode: false,
    webhook: {
      url: webhookUrl,
      enabled: true,
      webhookByEvents: false,
      events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE'],
    },
  }
  const res = await fetch(`${base}/instance/create`, {
    method: 'POST',
    headers: evoHeaders(),
    body: JSON.stringify(body),
    signal: withOptionalTimeout(signal, 25_000),
  })
  if (res.ok) return { ok: true }
  const t = await res.text().catch(() => '')
  const dup =
    res.status === 403 ||
    res.status === 409 ||
    t.toLowerCase().includes('already') ||
    t.toLowerCase().includes('exist')
  if (dup) return { ok: true }
  return { ok: false, error: t.slice(0, 400) || `Evolution create ${res.status}` }
}

function extractConnectionState(json: Record<string, unknown>): string {
  const inst = json.instance as Record<string, unknown> | undefined
  const state =
    (typeof inst?.state === 'string' && inst.state) ||
    (typeof json.state === 'string' && json.state) ||
    (typeof inst?.status === 'string' && inst.status) ||
    ''
  return String(state)
}

/**
 * Extrai imagem QR da resposta de `/instance/connect`.
 * `code` na Evolution é o token de pareamento (ex.: "2@abc..."), NÃO é PNG base64 — usar `base64` primeiro.
 */
function extractEvolutionQrImage(data: Record<string, unknown>): string | null {
  const qrcode = data.qrcode as { base64?: string } | undefined
  const candidates = [
    typeof qrcode?.base64 === 'string' ? qrcode.base64 : '',
    typeof data.base64 === 'string' ? data.base64 : '',
    typeof data.code === 'string' && data.code.startsWith('data:image') ? data.code : '',
  ].filter((s) => s.length > 80)

  const raw = candidates[0]
  if (!raw) return null
  const trimmed = raw.trim()
  if (trimmed.startsWith('data:image')) return trimmed
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed.replace(/\s/g, ''))) {
    return `data:image/png;base64,${trimmed}`
  }
  return null
}

/** Cria instância Evolution e credenciais para gravar no tenant (id + token). */
export async function createEvolutionBotClient(
  name: string,
  tenantId: string
): Promise<{
  success: boolean
  data?: { id: string; apiKey: string; name: string; isActive: boolean }
  error?: string
}> {
  try {
    assertEvolutionServerConfigured()
    const base = resolveEvolutionBaseUrl(null)
    const instanceName = randomUUID()
    const webhookUrl = getEvolutionDefaultWebhookUrl()

    const body = {
      instanceName,
      integration: 'WHATSAPP-BAILEYS',
      qrcode: false,
      webhook: {
        url: webhookUrl,
        enabled: true,
        webhookByEvents: false,
        events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE'],
      },
    }

    let res = await fetch(`${base}/instance/create`, {
      method: 'POST',
      headers: evoHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    })

    if (!res.ok) {
      const t = await res.text().catch(() => '')
      const exists =
        res.status === 403 ||
        res.status === 409 ||
        t.toLowerCase().includes('already') ||
        t.toLowerCase().includes('exist')
      if (!exists) {
        return { success: false, error: t.slice(0, 400) || `Evolution create ${res.status}` }
      }
    }

    const created = res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null
    const hash = (created?.hash as Record<string, unknown> | undefined)?.apikey
    const apiKey =
      typeof hash === 'string' && hash.trim()
        ? `${instanceName}:${hash.trim()}`
        : `${instanceName}:${getEvolutionServerApiKey()}`

    logger.info('Evolution instância criada', { tenantId, instanceName, name })
    return {
      success: true,
      data: {
        id: instanceName,
        apiKey,
        name,
        isActive: true,
      },
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    return { success: false, error: msg }
  }
}

export async function evolutionCreateWhatsAppSession(
  botApiUrl: string,
  clientId: string,
  _apiKey: string,
  retries: number = 2
): Promise<{ success: boolean; data?: EvoSessionRow; error?: string }> {
  assertEvolutionServerConfigured()
  const base = resolveEvolutionBaseUrl(botApiUrl)
  const cid = String(clientId || '').trim()
  if (!cid) return { success: false, error: 'clientId vazio' }

  return whatsappBotCircuitBreaker.execute(async () => {
    return retryNetworkOperation(async () => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const stRes = await fetch(`${base}/instance/connectionState/${encodeURIComponent(cid)}`, {
            method: 'GET',
            headers: evoHeaders(),
            cache: 'no-store',
            signal: AbortSignal.timeout(15_000),
          })
          if (stRes.status === 404) {
            const ensured = await ensureEvolutionInstanceExists(base, cid)
            if (!ensured.ok) {
              return { success: false, error: ensured.error || 'Instância Evolution não encontrada e não foi possível criar.' }
            }
          }
          let stateRes = stRes
          if (stRes.status === 404) {
            stateRes = await fetch(`${base}/instance/connectionState/${encodeURIComponent(cid)}`, {
              method: 'GET',
              headers: evoHeaders(),
              cache: 'no-store',
              signal: AbortSignal.timeout(15_000),
            })
          }
          if (stateRes.ok) {
            const j = (await stateRes.json().catch(() => ({}))) as Record<string, unknown>
            const rawState = extractConnectionState(j)
            const status = mapConnectionState(rawState)
            if (status === 'READY') {
              return {
                success: true,
                data: { sessionId: cid, status: 'READY', message: 'Conectado (Evolution).' },
              }
            }
          }

          let conn = await fetch(`${base}/instance/connect/${encodeURIComponent(cid)}`, {
            method: 'GET',
            headers: evoHeaders(),
            cache: 'no-store',
            signal: AbortSignal.timeout(20_000),
          })
          if (!conn.ok && conn.status === 404) {
            const ensured = await ensureEvolutionInstanceExists(base, cid)
            if (!ensured.ok) {
              const errText = ensured.error || (await conn.text().catch(() => ''))
              return { success: false, error: errText.slice(0, 300) || `Evolution connect ${conn.status}` }
            }
            conn = await fetch(`${base}/instance/connect/${encodeURIComponent(cid)}`, {
              method: 'GET',
              headers: evoHeaders(),
              cache: 'no-store',
              signal: AbortSignal.timeout(20_000),
            })
          }
          if (!conn.ok) {
            const errText = await conn.text().catch(() => '')
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 800 * attempt))
              continue
            }
            return { success: false, error: errText.slice(0, 300) || `Evolution connect ${conn.status}` }
          }

          const connJson = (await conn.json().catch(() => ({}))) as Record<string, unknown>
          const qrCode = extractEvolutionQrImage(connJson)

          return {
            success: true,
            data: {
              sessionId: cid,
              status: 'QR_CODE_PENDING',
              message: 'Escaneie o QR Code (Evolution).',
              ...(qrCode ? { qrCode } : {}),
            },
          }
        } catch (e: unknown) {
          if (attempt >= retries) {
            return { success: false, error: e instanceof Error ? e.message : String(e) }
          }
          await new Promise((r) => setTimeout(r, 800 * attempt))
        }
      }
      return { success: false, error: 'Falha ao iniciar sessão Evolution' }
    })
  })
}

export async function evolutionGetQRCode(
  botApiUrl: string,
  clientId: string,
  _sessionId: string,
  _apiKey: string
): Promise<{ success: boolean; qrCode?: string; error?: string }> {
  assertEvolutionServerConfigured()
  const base = resolveEvolutionBaseUrl(botApiUrl)
  const cid = String(clientId || '').trim()
  let res = await fetch(`${base}/instance/connect/${encodeURIComponent(cid)}`, {
    method: 'GET',
    headers: evoHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok && res.status === 404) {
    const ensured = await ensureEvolutionInstanceExists(base, cid)
    if (!ensured.ok) {
      return { success: false, error: ensured.error || `HTTP ${res.status}` }
    }
    res = await fetch(`${base}/instance/connect/${encodeURIComponent(cid)}`, {
      method: 'GET',
      headers: evoHeaders(),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  }
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    return { success: false, error: t.slice(0, 300) || `HTTP ${res.status}` }
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  const finalQR = extractEvolutionQrImage(data)
  if (!finalQR) {
    return { success: false, error: 'QR ainda não disponível na Evolution. Aguarde e tente de novo.' }
  }
  return { success: true, qrCode: finalQR }
}

export async function evolutionGetSessionStatus(
  botApiUrl: string,
  clientId: string,
  sessionId: string,
  _apiKey: string,
  retries: number = 3
): Promise<{ success: boolean; status?: EvoSessionRow; error?: string }> {
  assertEvolutionServerConfigured()
  const base = resolveEvolutionBaseUrl(botApiUrl)
  const cid = String(clientId || '').trim()
  const sid = String(sessionId || cid).trim() || cid

  let lastErr: string | undefined
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${base}/instance/connectionState/${encodeURIComponent(cid)}`, {
        method: 'GET',
        headers: evoHeaders(),
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) {
        lastErr = await res.text().catch(() => `HTTP ${res.status}`)
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 500 * attempt))
          continue
        }
        return { success: false, error: lastErr }
      }
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>
      const rawState = extractConnectionState(j)
      const status = mapConnectionState(rawState)
      return {
        success: true,
        status: {
          sessionId: sid,
          status,
          message: `Evolution: ${rawState || status}`,
        },
      }
    } catch (e: unknown) {
      lastErr = e instanceof Error ? e.message : String(e)
      if (attempt >= retries) return { success: false, error: lastErr }
      await new Promise((r) => setTimeout(r, 500 * attempt))
    }
  }
  return { success: false, error: lastErr || 'Erro Evolution status' }
}

export async function evolutionDeleteSession(
  botApiUrl: string,
  clientId: string,
  sessionId: string,
  _apiKey: string
): Promise<{ success: boolean; error?: string }> {
  assertEvolutionServerConfigured()
  const base = resolveEvolutionBaseUrl(botApiUrl)
  const instance = encodeURIComponent(String(clientId || sessionId).trim())
  const res = await fetch(`${base}/instance/delete/${instance}`, {
    method: 'DELETE',
    headers: evoHeaders(),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok && res.status !== 404) {
    const t = await res.text().catch(() => '')
    return { success: false, error: t.slice(0, 400) || `HTTP ${res.status}` }
  }
  return { success: true }
}

export async function evolutionListSessions(
  botApiUrl: string,
  clientId: string,
  _apiKey: string,
  signal?: AbortSignal
): Promise<{ success: boolean; sessions?: any[]; error?: string }> {
  assertEvolutionServerConfigured()
  const base = resolveEvolutionBaseUrl(botApiUrl)
  const cid = String(clientId || '').trim()

  const res = await fetch(`${base}/instance/fetchInstances`, {
    method: 'GET',
    headers: evoHeaders(),
    cache: 'no-store',
    signal: withOptionalTimeout(signal, 15_000),
  })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    return { success: false, error: t.slice(0, 400) || `HTTP ${res.status}` }
  }

  const raw = await res.json().catch(() => null)
  const rows: unknown[] = Array.isArray(raw) ? raw : Array.isArray((raw as any)?.instance) ? (raw as any).instance : []

  const match = rows.find((row) => {
    const o = row as Record<string, unknown>
    const name =
      String(o?.name || (o?.instance as Record<string, unknown>)?.instanceName || o?.instanceName || '').trim()
    return name === cid
  })

  if (!match) {
    return { success: true, sessions: [] }
  }

  const st = await evolutionGetSessionStatus(botApiUrl, cid, cid, _apiKey, 1)
  const statusVal = st.success && st.status ? st.status.status : 'CONNECTING'
  return {
    success: true,
    sessions: [
      {
        sessionId: cid,
        status: statusVal,
      },
    ],
  }
}

export async function evolutionFetchBotSessionListResponse(
  botApiUrl: string,
  clientId: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<Response> {
  const r = await evolutionListSessions(botApiUrl, clientId, apiKey, signal)
  if (!r.success) {
    return new Response(JSON.stringify({ success: false, message: r.error || 'Erro Evolution' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return new Response(JSON.stringify({ success: true, data: r.sessions || [] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}
