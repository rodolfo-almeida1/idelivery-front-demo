const EVENTS_POLLING_URL = 'https://merchant-api.ifood.com.br/events/v1.0/events:polling'
const EVENTS_ACK_URL = 'https://merchant-api.ifood.com.br/events/v1.0/events/acknowledgment'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function normalizePollEventList(json: unknown): unknown[] {
  if (Array.isArray(json)) return json
  const root = asRecord(json)
  if (!root) return []
  for (const key of ['events', 'data', 'items']) {
    const row = root[key]
    if (Array.isArray(row)) return row
  }
  return []
}

/** IDs de todos os eventos retornados no polling (inclui eventos que falham no parse). */
export function extractIfoodEventIdsFromPollResponse(json: unknown): string[] {
  return normalizePollEventList(json)
    .map((row) => str(asRecord(row)?.id))
    .filter(Boolean)
}

export type IfoodPollResult = {
  events: IfoodPollingEvent[]
  rawItems: unknown[]
  status: number
  error?: string
}

export type IfoodPollingEvent = {
  id: string
  code: string
  fullCode: string
  orderId: string
  merchantId: string
  createdAt: string
}

export function parseIfoodPollingEvent(row: unknown): IfoodPollingEvent | null {
  const r = asRecord(row)
  if (!r) return null
  const id = str(r.id)
  const orderId = str(r.orderId)
  const merchantId = str(r.merchantId)
  const code = str(r.fullCode) || str(r.code)
  if (!id || !orderId || !merchantId || !code) return null
  return {
    id,
    code: str(r.code) || code,
    fullCode: code,
    orderId,
    merchantId,
    createdAt: str(r.createdAt) || new Date(0).toISOString(),
  }
}

/**
 * GET /events:polling — eventos pendentes da loja (token OAuth distribuído).
 * @see https://developer.ifood.com.br/pt-BR/docs/guides/modules/events/polling-overview
 */
export async function pollIfoodEvents(
  accessToken: string,
  merchantId: string
): Promise<IfoodPollResult> {
  try {
    const res = await fetch(EVENTS_POLLING_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        accept: 'application/json',
        'x-polling-merchants': merchantId,
      },
      cache: 'no-store',
    })

    if (res.status === 204) {
      return { events: [], rawItems: [], status: 204 }
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return {
        events: [],
        rawItems: [],
        status: res.status,
        error: text.slice(0, 300) || res.statusText,
      }
    }

    const json = (await res.json().catch(() => null)) as unknown
    const rawItems = normalizePollEventList(json)
    const events = rawItems
      .map(parseIfoodPollingEvent)
      .filter((e): e is IfoodPollingEvent => Boolean(e))
    return { events, rawItems, status: res.status }
  } catch (e) {
    return {
      events: [],
      rawItems: [],
      status: 0,
      error: e instanceof Error ? e.message : 'poll failed',
    }
  }
}

const ACK_CHUNK = 500

function ackAcceptedStatus(status: number): boolean {
  return status === 200 || status === 202 || status === 204
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Corpo do ACK: preferir payload completo do polling (doc iFood); fallback `{ id }`. */
function buildAckRequestBody(rawItems: unknown[], eventIds: string[]): unknown[] {
  const fromPoll = rawItems.filter(
    (row) => row !== null && typeof row === 'object' && !Array.isArray(row) && str(asRecord(row)?.id)
  )
  if (fromPoll.length > 0) return fromPoll
  return eventIds.map((id) => ({ id }))
}

/**
 * POST /events/acknowledgment — confirma recebimento (até 2000 ids por request).
 * Firefly Audit (homologação POLLING): só conta ACK após GET :polling retornar os eventos.
 */
export async function acknowledgeIfoodEvents(
  accessToken: string,
  eventIds: string[],
  opts?: { merchantId?: string; maxAttempts?: number; rawItems?: unknown[] }
): Promise<{ ok: boolean; status: number; error?: string }> {
  const unique = [...new Set(eventIds.map((id) => id.trim()).filter(Boolean))]
  if (unique.length === 0) return { ok: true, status: 202 }

  const maxAttempts = Math.max(1, Math.min(5, opts?.maxAttempts ?? 3))
  const merchantId = opts?.merchantId?.trim()
  const bodyItems = buildAckRequestBody(opts?.rawItems ?? [], unique)

  try {
    let lastStatus = 202
    let lastError: string | undefined

    for (let i = 0; i < bodyItems.length; i += ACK_CHUNK) {
      const chunk = bodyItems.slice(i, i + ACK_CHUNK)

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${accessToken}`,
          accept: 'application/json',
          'Content-Type': 'application/json',
        }
        if (merchantId) headers['x-polling-merchants'] = merchantId

        const res = await fetch(EVENTS_ACK_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify(chunk),
          cache: 'no-store',
        })
        lastStatus = res.status
        if (ackAcceptedStatus(res.status)) break

        const text = await res.text().catch(() => '')
        lastError = text.slice(0, 300) || res.statusText
        if (attempt < maxAttempts) {
          await sleep(350 * attempt)
          continue
        }
        return { ok: false, status: res.status, error: lastError }
      }
    }
    return { ok: true, status: lastStatus }
  } catch (e) {
    return { ok: false, status: 0, error: e instanceof Error ? e.message : 'ack failed' }
  }
}
