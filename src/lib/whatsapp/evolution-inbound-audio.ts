import { getEvolutionServerApiKey, resolveEvolutionBaseUrl } from '@/lib/whatsapp/evolution-config'

/** Linha `messages.upsert` da Evolution (Baileys) com áudio/nota de voz. */
export type EvolutionInboundAudioRow = {
  key: Record<string, unknown>
  message: Record<string, unknown>
  messageTimestamp?: unknown
  pushName?: unknown
}

const AUDIO_MESSAGE_KEYS = ['audioMessage', 'pttMessage'] as const

function extractEvolutionMessageRows(rawData: unknown): unknown[] {
  if (Array.isArray(rawData)) return rawData
  if (rawData && typeof rawData === 'object') {
    const d = rawData as Record<string, unknown>
    if (Array.isArray(d.messages)) return d.messages
    return [rawData]
  }
  return []
}

function rowHasAudioMessage(msg: Record<string, unknown>): boolean {
  return AUDIO_MESSAGE_KEYS.some((k) => {
    const block = msg[k]
    return block && typeof block === 'object'
  })
}

function readAudioSeconds(msg: Record<string, unknown>): number | undefined {
  for (const k of AUDIO_MESSAGE_KEYS) {
    const block = msg[k] as Record<string, unknown> | undefined
    if (!block) continue
    const sec = Number(block.seconds)
    if (Number.isFinite(sec) && sec > 0) return sec
  }
  return undefined
}

/**
 * Detecta nota de voz / áudio no payload Evolution bruto (antes da normalização só-texto).
 */
export function extractEvolutionInboundAudioRow(
  rawBody: Record<string, unknown>
): EvolutionInboundAudioRow | null {
  const rawInner = rawBody.data
  const data =
    typeof rawInner === 'object' && rawInner !== null ? (rawInner as Record<string, unknown>) : rawBody
  const rows = extractEvolutionMessageRows(data)
  const first = rows[0]
  if (!first || typeof first !== 'object') return null
  const m = first as Record<string, unknown>
  const key = (m.key as Record<string, unknown>) || {}
  const innerMsg = (m.message as Record<string, unknown>) || {}
  if (!rowHasAudioMessage(innerMsg)) return null
  if (!key.remoteJid && !key.remoteJidAlt && !key.id) return null
  return {
    key,
    message: innerMsg,
    messageTimestamp: m.messageTimestamp,
    pushName: m.pushName,
  }
}

function parseBase64FromEvolutionResponse(payload: unknown): { base64: string; mimetype: string } | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  const nested =
    p.data && typeof p.data === 'object' && !Array.isArray(p.data)
      ? (p.data as Record<string, unknown>)
      : p
  const rawB64 =
    (typeof nested.base64 === 'string' && nested.base64) ||
    (typeof p.base64 === 'string' && p.base64) ||
    ''
  const b64 = rawB64.replace(/^data:[^;]+;base64,/, '').trim()
  if (!b64) return null
  const mimetype =
    (typeof nested.mimetype === 'string' && nested.mimetype) ||
    (typeof p.mimetype === 'string' && p.mimetype) ||
    'audio/ogg'
  return { base64: b64, mimetype }
}

/**
 * Baixa mídia de áudio via Evolution `getBase64FromMediaMessage`.
 * @see https://doc.evolution-api.com/v2/api-reference/chat-controller/get-base64
 */
export async function evolutionFetchInboundAudioBase64(input: {
  tenantWebhookOrBase: string | null | undefined
  instanceName: string
  audioRow: EvolutionInboundAudioRow
}): Promise<{ base64: string; mimetype: string } | { error: string }> {
  const apiKey = getEvolutionServerApiKey()
  if (!apiKey) return { error: 'WHATSAPP_EVOLUTION_API_KEY não configurada.' }

  const base = resolveEvolutionBaseUrl(input.tenantWebhookOrBase)
  if (!base) return { error: 'URL da Evolution não configurada.' }

  const instance = String(input.instanceName || '').trim()
  if (!instance) return { error: 'Instância WhatsApp inválida.' }

  const url = `${base.replace(/\/$/, '')}/chat/getBase64FromMediaMessage/${encodeURIComponent(instance)}`
  const messagePayload = {
    key: input.audioRow.key,
    message: input.audioRow.message,
    ...(input.audioRow.messageTimestamp != null ? { messageTimestamp: input.audioRow.messageTimestamp } : {}),
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({
        message: messagePayload,
        convertToMp4: false,
      }),
      signal: AbortSignal.timeout(45_000),
    })
    const text = await res.text()
    let json: unknown = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }
    if (!res.ok) {
      const errMsg =
        json && typeof json === 'object' && 'message' in (json as object)
          ? String((json as { message?: unknown }).message)
          : text.slice(0, 300)
      return { error: `Evolution getBase64 (${res.status}): ${errMsg || 'falha'}` }
    }
    const parsed = parseBase64FromEvolutionResponse(json)
    if (!parsed) return { error: 'Evolution não retornou base64 do áudio.' }
    return parsed
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Falha ao baixar áudio.' }
  }
}

export function getEvolutionInboundAudioDurationSeconds(audioRow: EvolutionInboundAudioRow): number | undefined {
  return readAudioSeconds(audioRow.message)
}
