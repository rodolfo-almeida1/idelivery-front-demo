const OPENAI_TRANSCRIPTIONS_URL = 'https://api.openai.com/v1/audio/transcriptions'
const WHISPER_MODEL = 'whisper-1'

/** Limite conservador (Whisper aceita até 25MB; áudios longos custam mais). */
export const WHATSAPP_INBOUND_AUDIO_MAX_BYTES = 5 * 1024 * 1024
/** Notas de voz muito longas: pedir texto em vez de transcrever. */
export const WHATSAPP_INBOUND_AUDIO_MAX_SECONDS = 120

const audioTranscribeAttempts = new Map<string, { count: number; resetAt: number }>()
const RATE_WINDOW_MS = 60_000
const RATE_MAX_PER_CONTACT = 12

function checkAudioTranscribeRateLimit(tenantId: string, contactId: string): boolean {
  const key = `${tenantId}:${contactId}`
  const now = Date.now()
  const cur = audioTranscribeAttempts.get(key)
  if (!cur || cur.resetAt <= now) {
    audioTranscribeAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return false
  }
  cur.count += 1
  audioTranscribeAttempts.set(key, cur)
  return cur.count > RATE_MAX_PER_CONTACT
}

function extensionForMimetype(mimetype: string): string {
  const m = mimetype.toLowerCase()
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3'
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a'
  if (m.includes('wav')) return 'wav'
  if (m.includes('webm')) return 'webm'
  return 'ogg'
}

export type TranscribeInboundAudioResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'missing_api_key' | 'too_large' | 'too_long' | 'rate_limited' | 'empty' | 'api_error'; detail?: string }

/**
 * Transcreve áudio (PT-BR) via OpenAI Whisper para texto usado pelo agente WhatsApp.
 */
export async function transcribeInboundWhatsAppAudio(input: {
  base64: string
  mimetype: string
  tenantId: string
  contactId: string
  durationSeconds?: number
}): Promise<TranscribeInboundAudioResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  if (!apiKey) return { ok: false, reason: 'missing_api_key' }

  if (checkAudioTranscribeRateLimit(input.tenantId, input.contactId)) {
    return { ok: false, reason: 'rate_limited' }
  }

  const duration = input.durationSeconds
  if (duration != null && duration > WHATSAPP_INBOUND_AUDIO_MAX_SECONDS) {
    return { ok: false, reason: 'too_long', detail: String(Math.round(duration)) }
  }

  let buffer: Buffer
  try {
    buffer = Buffer.from(input.base64.replace(/^data:[^;]+;base64,/, ''), 'base64')
  } catch {
    return { ok: false, reason: 'api_error', detail: 'base64 inválido' }
  }

  if (!buffer.length) return { ok: false, reason: 'empty' }
  if (buffer.length > WHATSAPP_INBOUND_AUDIO_MAX_BYTES) {
    return { ok: false, reason: 'too_large', detail: String(buffer.length) }
  }

  const ext = extensionForMimetype(input.mimetype)
  const blob = new Blob([buffer], { type: input.mimetype || 'audio/ogg' })
  const form = new FormData()
  form.append('file', blob, `whatsapp-voice.${ext}`)
  form.append('model', WHISPER_MODEL)
  form.append('language', 'pt')
  form.append('response_format', 'json')

  try {
    const res = await fetch(OPENAI_TRANSCRIPTIONS_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(90_000),
    })
    const raw = await res.text()
    if (!res.ok) {
      console.warn('[WhatsApp Audio] Whisper falhou:', res.status, raw.slice(0, 400))
      return { ok: false, reason: 'api_error', detail: `HTTP ${res.status}` }
    }
    let parsed: { text?: string } = {}
    try {
      parsed = JSON.parse(raw) as { text?: string }
    } catch {
      return { ok: false, reason: 'api_error', detail: 'resposta inválida' }
    }
    const text = String(parsed.text || '').trim()
    if (!text) return { ok: false, reason: 'empty' }
    return { ok: true, text }
  } catch (e) {
    console.warn('[WhatsApp Audio] Whisper erro:', e)
    return { ok: false, reason: 'api_error', detail: e instanceof Error ? e.message : 'erro' }
  }
}

export function buildWhatsAppAudioTranscriptionFailedReply(
  reason: 'missing_api_key' | 'too_large' | 'too_long' | 'rate_limited' | 'empty' | 'api_error'
): string {
  if (reason === 'missing_api_key') {
    return (
      'No momento não consigo processar áudio por aqui. Pode mandar sua mensagem em texto, por favor?'
    )
  }
  if (reason === 'too_long') {
    return (
      'Recebi seu áudio, mas ele ficou longo demais para eu processar por aqui. ' +
      'Pode mandar em texto ou gravar um áudio mais curto?'
    )
  }
  if (reason === 'too_large') {
    return (
      'Recebi seu áudio, mas o arquivo ficou grande demais para eu ouvir por aqui. ' +
      'Pode resumir em texto ou mandar um áudio menor?'
    )
  }
  if (reason === 'rate_limited') {
    return 'Recebi vários áudios seguidos. Aguarde um instante e mande de novo, ou escreva em texto.'
  }
  return (
    'Não consegui entender seu áudio direito. Pode repetir em texto ou gravar o áudio de novo, por favor?'
  )
}
