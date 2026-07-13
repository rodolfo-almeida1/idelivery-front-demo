/**
 * Converte webhook Evolution (v2) para o formato esperado pelo handler legado do iDelivery
 * (`clientId`, `from`, `message`, `fromMe`, `messageId` em `data`).
 */
export function tryNormalizeEvolutionWebhookPayload(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const eventRaw = String(b.event || '').toLowerCase().replace(/_/g, '.')
  const isUpsert =
    eventRaw.includes('messages.upsert') ||
    String(b.event || '').toUpperCase().includes('MESSAGES_UPSERT')

  const instance = String(b.instance || '').trim()
  if (!instance) return null

  const rawData = b.data
  const rows = extractEvolutionMessageRows(rawData)
  const first = rows[0]
  if (!first || typeof first !== 'object') return null
  const m = first as Record<string, unknown>
  const key = (m.key as Record<string, unknown>) || {}
  const hasBaileysMessageKey = Boolean(key.remoteJid || key.remoteJidAlt)
  if (!isUpsert && !hasBaileysMessageKey) return null
  const remoteJid = String(key.remoteJid || key.remoteJidAlt || '').trim()
  const fromMe = Boolean(key.fromMe)
  const messageId = String(key.id || m.messageTimestamp || '').trim()

  const msg = (m.message as Record<string, unknown>) || {}
  const message =
    extractConversationText(msg) ||
    extractExtendedText(msg) ||
    extractImageCaption(msg) ||
    ''

  if (!remoteJid && !message && !fromMe) return null

  return {
    clientId: instance,
    from: remoteJid,
    message,
    fromMe,
    messageId,
    pushName: m.pushName || m.name,
  }
}

function extractEvolutionMessageRows(rawData: unknown): unknown[] {
  if (Array.isArray(rawData)) return rawData
  if (rawData && typeof rawData === 'object') {
    const d = rawData as Record<string, unknown>
    if (Array.isArray(d.messages)) return d.messages
    return [rawData]
  }
  return []
}

function extractConversationText(msg: Record<string, unknown>): string {
  const c = msg.conversation
  return typeof c === 'string' ? c : ''
}

function extractExtendedText(msg: Record<string, unknown>): string {
  const e = msg.extendedTextMessage as Record<string, unknown> | undefined
  const t = e?.text
  return typeof t === 'string' ? t : ''
}

function extractImageCaption(msg: Record<string, unknown>): string {
  const im = msg.imageMessage as Record<string, unknown> | undefined
  const c = im?.caption
  return typeof c === 'string' ? c : ''
}
