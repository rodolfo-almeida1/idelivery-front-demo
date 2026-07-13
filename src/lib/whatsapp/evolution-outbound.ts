import { getEvolutionServerApiKey } from '@/lib/whatsapp/evolution-config'
import type { BotSendRetryResult } from '@/lib/whatsapp/bot-send-retry'
import { humanizeBotIntegrationError } from '@/lib/whatsapp/bot-send-retry'

export function evolutionNormalizeRecipientDigits(number: string): string {
  return number.includes('@') ? number.split('@')[0]!.replace(/\D/g, '') : number.replace(/\D/g, '')
}

/**
 * Indicador "digitando..." na Evolution (v2).
 * @see https://doc.evolution-api.com/v2/api-reference/chat-controller/send-presence
 */
export async function evolutionSendTypingPresence(input: {
  baseUrl: string
  instanceName: string
  number: string
  /** Duração sugerida do estado "composing" em ms (clamp 800–12000). */
  delayMs?: number
}): Promise<void> {
  const key = getEvolutionServerApiKey()
  if (!key) return
  const base = input.baseUrl.replace(/\/$/, '')
  const num = evolutionNormalizeRecipientDigits(input.number)
  if (!num) return
  const delay = Math.max(800, Math.min(12_000, input.delayMs ?? 4500))
  const url = `${base}/chat/sendPresence/${encodeURIComponent(input.instanceName)}`
  const body = { number: num, presence: 'composing' as const, delay }
  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    /* best-effort */
  }
}

/**
 * Envio de texto via Evolution API v2.
 * @see https://doc.evolution-api.com/v2/api-reference/message-controller/send-text
 */
export async function evolutionSendTextMessage(input: {
  baseUrl: string
  instanceName: string
  number: string
  text: string
  idempotencyKey: string
  linkPreview?: boolean
  maxAttempts?: number
  timeoutMs?: number
}): Promise<BotSendRetryResult> {
  const maxAttempts = Math.max(1, input.maxAttempts ?? 4)
  const timeoutMs = input.timeoutMs ?? 15_000
  const key = getEvolutionServerApiKey()
  if (!key) {
    return { ok: false, error: 'WHATSAPP_EVOLUTION_API_KEY não configurada.', attempts: 0 }
  }

  const url = `${input.baseUrl.replace(/\/$/, '')}/message/sendText/${encodeURIComponent(input.instanceName)}`
  const num = evolutionNormalizeRecipientDigits(input.number)

  let lastError = 'Erro ao enviar'
  let lastStatus: number | undefined

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          'X-Idempotency-Key': input.idempotencyKey,
        },
        body: JSON.stringify({
          number: num,
          text: input.text,
          linkPreview: input.linkPreview ?? false,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const text = await res.text()
      if (res.ok) return { ok: true, status: res.status, attempts: attempt }
      lastStatus = res.status
      lastError = humanizeBotIntegrationError(res.status, text)
      const retryable = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, status: res.status, error: lastError, attempts: attempt }
      }
    } catch (e: unknown) {
      lastStatus = undefined
      lastError = e instanceof Error && e.name === 'AbortError' ? 'Tempo esgotado ao falar com a Evolution API.' : String(e)
      if (attempt === maxAttempts) return { ok: false, error: lastError, attempts: attempt }
    }
    await new Promise((r) => setTimeout(r, Math.min(750 * 2 ** (attempt - 1), 8000)))
  }
  return { ok: false, error: lastError, attempts: maxAttempts }
}

/**
 * Envio de mídia (imagem) via Evolution API v2.
 * @see https://doc.evolution-api.com/v2/api-reference/message-controller/send-media
 */
export async function evolutionSendMediaMessage(input: {
  baseUrl: string
  instanceName: string
  number: string
  mediaUrl: string
  caption?: string
  idempotencyKey: string
  fileName?: string
  maxAttempts?: number
  timeoutMs?: number
}): Promise<BotSendRetryResult> {
  const maxAttempts = Math.max(1, input.maxAttempts ?? 4)
  const timeoutMs = input.timeoutMs ?? 25_000
  const key = getEvolutionServerApiKey()
  if (!key) {
    return { ok: false, error: 'WHATSAPP_EVOLUTION_API_KEY não configurada.', attempts: 0 }
  }

  const url = `${input.baseUrl.replace(/\/$/, '')}/message/sendMedia/${encodeURIComponent(input.instanceName)}`
  const num = evolutionNormalizeRecipientDigits(input.number)

  let lastError = 'Erro ao enviar imagem'

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          'X-Idempotency-Key': input.idempotencyKey,
        },
        body: JSON.stringify({
          number: num,
          mediatype: 'image',
          media: input.mediaUrl,
          caption: input.caption || undefined,
          fileName: input.fileName || 'imagem.jpg',
        }),
        signal: AbortSignal.timeout(timeoutMs),
      })
      const text = await res.text()
      if (res.ok) return { ok: true, status: res.status, attempts: attempt }
      lastError = humanizeBotIntegrationError(res.status, text)
      const retryable = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, status: res.status, error: lastError, attempts: attempt }
      }
    } catch (e: unknown) {
      lastError =
        e instanceof Error && e.name === 'AbortError'
          ? 'Tempo esgotado ao enviar imagem pela Evolution API.'
          : String(e)
      if (attempt === maxAttempts) return { ok: false, error: lastError, attempts: attempt }
    }
    await new Promise((r) => setTimeout(r, Math.min(750 * 2 ** (attempt - 1), 8000)))
  }
  return { ok: false, error: lastError, attempts: maxAttempts }
}
