import { NextRequest, NextResponse } from 'next/server'
import {
  getInstagramIntegrationForRecipient,
  getPlatformInstagramIntegration,
  verifyMetaSignature,
} from '@/lib/integrations/meta/instagram-client'
import { persistInstagramInboundMessage } from '@/lib/instagram/inbox-store'
import { handleInstagramSalesMessage } from '@/lib/instagram/sales-agent'

type MetaMessagingEvent = {
  sender?: { id?: string }
  recipient?: { id?: string }
  timestamp?: number
  message?: {
    mid?: string
    text?: string
    is_echo?: boolean
    attachments?: unknown[]
  }
  postback?: {
    mid?: string
    title?: string
    payload?: string
  }
}

function normalizeEvents(payload: any): MetaMessagingEvent[] {
  const entries = Array.isArray(payload?.entry) ? payload.entry : []
  return entries.flatMap((entry: any) => (Array.isArray(entry?.messaging) ? entry.messaging : []))
}

function eventText(event: MetaMessagingEvent) {
  return (
    event.message?.text?.trim() ||
    event.postback?.title?.trim() ||
    event.postback?.payload?.trim() ||
    ''
  )
}

export async function GET(request: NextRequest) {
  const config = await getPlatformInstagramIntegration()
  const params = request.nextUrl.searchParams
  const mode = params.get('hub.mode')
  const token = params.get('hub.verify_token')
  const challenge = params.get('hub.challenge')

  if (mode === 'subscribe' && challenge && token && token === config?.verifyToken) {
    return new NextResponse(challenge, { status: 200 })
  }

  return NextResponse.json({ error: 'Token de verificação inválido' }, { status: 403 })
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const platformConfig = await getPlatformInstagramIntegration()
  const signature = request.headers.get('x-hub-signature-256')

  if (!verifyMetaSignature(rawBody, signature, platformConfig?.appSecret)) {
    return NextResponse.json({ error: 'Assinatura inválida' }, { status: 401 })
  }

  const payload = JSON.parse(rawBody || '{}')
  const events = normalizeEvents(payload)
  const results: Array<Record<string, unknown>> = []

  for (const event of events) {
    const senderId = event.sender?.id?.trim()
    const recipientId = event.recipient?.id?.trim()
    const text = eventText(event)
    const providerMessageId = event.message?.mid || event.postback?.mid || null

    if (!senderId || !recipientId || !text) {
      results.push({ skipped: true, reason: 'missing_sender_recipient_or_text' })
      continue
    }

    if (event.message?.is_echo || senderId === recipientId) {
      results.push({ skipped: true, reason: 'echo' })
      continue
    }

    const integration = await getInstagramIntegrationForRecipient(recipientId)
    if (!integration) {
      results.push({ skipped: true, reason: 'integration_not_configured', recipientId })
      continue
    }

    const stored = await persistInstagramInboundMessage({
      integration,
      senderId,
      recipientId,
      text,
      providerMessageId,
      timestamp: event.timestamp || null,
      rawPayload: event,
    })

    if (stored.duplicate) {
      results.push({ skipped: true, reason: 'duplicate', providerMessageId })
      continue
    }

    if (!integration.enabled) {
      results.push({ stored: true, replied: false, reason: 'integration_disabled' })
      continue
    }

    const agentResult = await handleInstagramSalesMessage({
      integration,
      conversationId: stored.conversation.id,
      leadId: stored.lead.id,
      instagramUserId: senderId,
      inboundMessage: text,
    })

    results.push({
      stored: true,
      replied: agentResult.sent,
      handoff: agentResult.handoff,
      intent: agentResult.intent,
    })
  }

  return NextResponse.json({ ok: true, processed: results.length, results })
}
