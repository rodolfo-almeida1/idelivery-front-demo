/**
 * Envio à API de integração do whatsapp-bot com retry e backoff.
 * Re-tenta em falhas transitórias (rede, timeout, 429, 5xx específicos).
 */

export interface BotSendRetryResult {
  ok: boolean
  status?: number
  error?: string
  attempts: number
}

const DEFAULT_MAX_ATTEMPTS = 4
const DEFAULT_TIMEOUT_MS = 15_000

/** HTTP que costumam ser transitórios — vale nova tentativa. */
const RETRYABLE_STATUS = new Set([429, 502, 503, 504])

function delayMs(attempt: number): number {
  return Math.min(750 * 2 ** (attempt - 1), 8000)
}

/**
 * Mensagem amigável para o painel / logs (pt-BR).
 */
export function humanizeBotIntegrationError(status: number, bodyText: string): string {
  const t = (bodyText || '').trim()
  if (status === 403) {
    return 'Integração do WhatsApp recusada pelo servidor. Verifique o segredo iDelivery (bot e app).'
  }
  if (status === 401) {
    return 'Credenciais do WhatsApp inválidas. Reconecte o WhatsApp nas configurações da loja.'
  }
  if (status === 429) {
    return 'Limite de envios atingido no momento. Tente de novo em alguns instantes.'
  }
  if (status >= 500) {
    return 'Serviço WhatsApp temporariamente indisponível. Novas tentativas foram feitas automaticamente.'
  }
  try {
    const j = JSON.parse(t) as { message?: string }
    if (j?.message && typeof j.message === 'string') {
      return j.message.slice(0, 220)
    }
  } catch {
    /* ignore */
  }
  if (t) return t.slice(0, 220)
  return `Erro HTTP ${status}`
}

function isRetryableNetworkError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return true
  const err = e as { name?: string; code?: string; message?: string }
  if (err.name === 'AbortError') return true
  if (err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') return true
  if (typeof err.message === 'string' && err.message.includes('fetch')) return true
  return false
}

/**
 * POST para .../integration/message/:clientId/send com retries.
 * `idempotencyKey`: obrigatório para o bot deduplicar — use a **mesma** chave em todas as tentativas (ex.: crypto.randomUUID() por parte da mensagem).
 */
export async function postIntegrationSendWithRetry(
  url: string,
  headers: Record<string, string>,
  body: { to: string; message: string },
  options?: {
    maxAttempts?: number
    timeoutMs?: number
    /** UUID v4 recomendado; mesma chave em retries = no máximo 1 envio no WhatsApp */
    idempotencyKey: string
  }
): Promise<BotSendRetryResult> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS)
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const idem = options?.idempotencyKey?.trim()
  if (!idem) {
    return {
      ok: false,
      error: 'idempotencyKey é obrigatório para envio ao bot (evita mensagens duplicadas).',
      attempts: 0,
    }
  }

  let lastError = 'Erro ao enviar'
  let lastStatus: number | undefined

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idem,
          ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })

      const text = await res.text()

      if (res.ok) {
        return { ok: true, status: res.status, attempts: attempt }
      }

      lastStatus = res.status
      lastError = humanizeBotIntegrationError(res.status, text)

      const retryable = RETRYABLE_STATUS.has(res.status)
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, status: res.status, error: lastError, attempts: attempt }
      }
    } catch (e: unknown) {
      lastStatus = undefined
      lastError =
        e instanceof Error && e.name === 'AbortError'
          ? 'Tempo esgotado ao falar com o bot de WhatsApp.'
          : e instanceof Error
            ? e.message
            : 'Erro de rede ao enviar'

      const retryable = isRetryableNetworkError(e)
      if (!retryable || attempt === maxAttempts) {
        return { ok: false, error: lastError, attempts: attempt }
      }
    }

    await new Promise((r) => setTimeout(r, delayMs(attempt)))
  }

  return { ok: false, status: lastStatus, error: lastError, attempts: maxAttempts }
}
