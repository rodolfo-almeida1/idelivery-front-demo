import {
  evolutionFetchInboundAudioBase64,
  extractEvolutionInboundAudioRow,
  getEvolutionInboundAudioDurationSeconds,
} from '@/lib/whatsapp/evolution-inbound-audio'
import {
  buildWhatsAppAudioTranscriptionFailedReply,
  transcribeInboundWhatsAppAudio,
} from '@/lib/whatsapp/transcribe-inbound-audio'

export type ResolveInboundUserMessageResult =
  | { kind: 'text'; text: string; messageType: 'TEXT' }
  | { kind: 'audio_transcribed'; text: string; messageType: 'AUDIO' }
  | { kind: 'audio_failed'; userReply: string; reason: string }
  | { kind: 'empty' }

/**
 * Texto que o agente deve processar: corpo da mensagem ou transcrição de áudio (Evolution).
 */
export async function resolveInboundUserMessageForAgent(input: {
  messageField: unknown
  fromMe: boolean
  rawBody: Record<string, unknown>
  tenantId: string
  contactId: string
  whatsappClientId: string | null
  whatsappWebhookUrl: string | null
  /** Quando false, pede ao cliente para enviar texto em vez de áudio. */
  whatsappAudioResponses?: boolean | null
}): Promise<ResolveInboundUserMessageResult> {
  const plain = typeof input.messageField === 'string' ? input.messageField.trim() : ''
  if (plain) return { kind: 'text', text: plain, messageType: 'TEXT' }
  if (input.fromMe) return { kind: 'empty' }

  const audioRow = extractEvolutionInboundAudioRow(input.rawBody)
  if (!audioRow) return { kind: 'empty' }

  if (input.whatsappAudioResponses === false) {
    return {
      kind: 'audio_failed',
      userReply:
        'Para eu te atender mais rápido, envie sua mensagem em texto, por favor. Se preferir, pode mandar em tópicos curtos.',
      reason: 'audio_disabled_by_tenant',
    }
  }

  const instanceName = String(input.whatsappClientId || '').trim()
  if (!instanceName) return { kind: 'empty' }

  const media = await evolutionFetchInboundAudioBase64({
    tenantWebhookOrBase: input.whatsappWebhookUrl,
    instanceName,
    audioRow,
  })
  if ('error' in media) {
    console.warn('[WhatsApp Audio] getBase64:', media.error)
    return {
      kind: 'audio_failed',
      userReply: buildWhatsAppAudioTranscriptionFailedReply('api_error'),
      reason: media.error,
    }
  }

  const durationSeconds = getEvolutionInboundAudioDurationSeconds(audioRow)
  const transcribed = await transcribeInboundWhatsAppAudio({
    base64: media.base64,
    mimetype: media.mimetype,
    tenantId: input.tenantId,
    contactId: input.contactId,
    durationSeconds,
  })

  if (!transcribed.ok) {
    console.warn('[WhatsApp Audio] transcrição:', transcribed.reason, transcribed.detail || '')
    return {
      kind: 'audio_failed',
      userReply: buildWhatsAppAudioTranscriptionFailedReply(transcribed.reason),
      reason: transcribed.reason,
    }
  }

  return {
    kind: 'audio_transcribed',
    text: transcribed.text,
    messageType: 'AUDIO',
  }
}
