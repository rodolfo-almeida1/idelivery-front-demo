import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { TenantStatus } from '@prisma/client'
import type { Prisma } from '@prisma/client'
import { isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'
import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage, withWhatsAppTypingWhile, sendWhatsAppTypingIndicator } from '@/lib/notifications/whatsapp'
import { storeWhatsAppMessage } from '@/lib/whatsapp/inbox-store'
import { registerSalesInboundReply } from '@/lib/marketing/sales-onboarding'
import {
  handleSalesAutonomousAgent,
  handleSalesAutonomousProspectAgent,
} from '@/lib/marketing/sales-autonomous-agent'
import {
  WHATSAPP_AI_SUPPRESS_OUTBOUND,
  WHATSAPP_AI_SUPPRESS_STORE_CLOSED,
  WHATSAPP_AI_SUPPRESS_STORE_PAUSED,
  activateWhatsAppHumanHandoff,
  buildInstabilityMessage,
  computeNextOpeningPortuguese,
  handleIncomingAiMessage,
  isStoreOpenNow,
  isWhatsAppHumanHandoffActiveForContact,
  notifyStoreClosedReplyDelivered,
  resolveWhatsAppMenuPlaceholdersForOutbound,
} from '@/lib/whatsapp/ai/aiHandler'
import { wasLikelySentByIntegration } from '@/lib/whatsapp/integration-outbound-dedup'
import { isWhatsAppAgentBlockedForContact } from '@/lib/whatsapp/agent-block'
import { buildMenuUrlWithBrazilDigits, buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import { agentIntroductionPhrase } from '@/lib/whatsapp/agent-settings'
import { buildSafeFallbackMessage, classifyInboundIntent, type InboundIntent } from '@/lib/whatsapp/runtime-control'
import {
  cleanupInboundDedupMaps,
  markInboundDedupeProcessed,
  releaseInboundDedupeProcessing,
  tryAcquireInboundDedupe,
} from '@/lib/whatsapp/webhook-inbound-dedup'
import {
  conversationSequenceBegin,
  conversationSequenceIsLatest,
} from '@/lib/whatsapp/conversation-sequence-store'
import {
  classifyWhatsAppContactId,
  isPrivateWhatsAppChat,
  redactWhatsAppContactIdForLog,
} from '@/lib/whatsapp/contact-id-kind'
import {
  expandContactIdsForWelcomeDetection,
  hasRecentMenuOrLinkedOrderContext,
  persistWelcomeBundleSentForToday,
  shouldOfferFirstContactWelcomeBundle,
} from '@/lib/whatsapp/first-contact-welcome'
import { evaluateInboundAutomatedPeerSuppression } from '@/lib/whatsapp/inbound-automated-peer'
import { tryNormalizeEvolutionWebhookPayload } from '@/lib/whatsapp/evolution-webhook'
import { pickOutboundMessageGapMs } from '@/lib/whatsapp/outbound-humanization'
import { resolveInboundUserMessageForAgent } from '@/lib/whatsapp/resolve-inbound-user-message'
import { getTenantCapabilities } from '@/lib/subscriptions/tenant-capabilities'

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const INBOUND_DEDUP_TTL_MS = 2 * 60 * 1000
const CONVERSATION_LOCK_TTL_MS = 20_000

function buildInboundDedupeKey(
  tenantId: string,
  contactId: string,
  inboundMessageId: unknown
): string | null {
  const inboundId = String(inboundMessageId || '').trim()
  if (!inboundId) return null
  return `wa-in:${tenantId}:${contactId}:${inboundId}`
}

function isPrismaUniqueError(error: unknown): boolean {
  const e = error as { code?: string }
  return e?.code === 'P2002'
}

function logWhatsAppEvent(event: string, payload: Record<string, unknown>) {
  try {
    console.log('[WhatsApp Webhook Event]', JSON.stringify({ event, ts: new Date().toISOString(), ...payload }))
  } catch {
    console.log('[WhatsApp Webhook Event]', event, payload)
  }
}

async function writeAuditEvent(input: {
  tenantId: string
  contactId: string
  event: string
  inboundMessageId?: string | null
  intent?: InboundIntent
  payload?: Record<string, unknown>
}) {
  try {
    await prisma.whatsAppEventAudit.create({
      data: {
        tenantId: input.tenantId,
        contactId: input.contactId,
        event: input.event,
        inboundMessageId: input.inboundMessageId || null,
        intent: input.intent || null,
        payload: (input.payload as Prisma.InputJsonValue | undefined) ?? undefined,
      },
    })
  } catch (error) {
    console.warn('[WhatsApp Webhook] Falha ao gravar auditoria:', error)
  }
}

async function acquireConversationLock(tenantId: string, contactId: string): Promise<string | null> {
  const now = Date.now()
  const token = randomUUID()
  const expiresAt = new Date(now + CONVERSATION_LOCK_TTL_MS)
  await prisma.whatsAppConversationLock.deleteMany({
    where: {
      tenantId,
      contactId,
      expiresAt: { lt: new Date(now) },
    },
  })
  try {
    await prisma.whatsAppConversationLock.create({
      data: {
        tenantId,
        contactId,
        token,
        expiresAt,
      },
    })
    return token
  } catch (error) {
    if (isPrismaUniqueError(error)) return null
    throw error
  }
}

async function releaseConversationLock(tenantId: string, contactId: string, token: string | null) {
  if (!token) return
  try {
    await prisma.whatsAppConversationLock.deleteMany({
      where: { tenantId, contactId, token },
    })
  } catch {
    // best effort
  }
}

function splitAiReplyIntoHumanBlocks(text: string): string[] {
  const normalized = String(text || '').replace(/\r/g, '').trim()
  if (!normalized) return []

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  const blocks: string[] = []
  for (const paragraph of paragraphs) {
    if (paragraph.length <= 260) {
      blocks.push(paragraph)
      continue
    }

    const sentences = paragraph
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (!sentences.length) {
      blocks.push(paragraph)
      continue
    }

    let current = ''
    for (const sentence of sentences) {
      const candidate = current ? `${current} ${sentence}` : sentence
      if (candidate.length > 260 && current) {
        blocks.push(current)
        current = sentence
      } else {
        current = candidate
      }
    }
    if (current) blocks.push(current)
  }

  return blocks.filter(Boolean)
}

/** GET: verificação do webhook (alguns bots fazem GET para validar a URL) */
export async function GET() {
  return NextResponse.json({ ok: true, webhook: 'whatsapp' })
}

export async function POST(request: NextRequest) {
  try {
    const bodyRaw = await request.json().catch(() => null)
    if (!bodyRaw || typeof bodyRaw !== 'object') {
      return NextResponse.json({ error: 'Payload inválido' }, { status: 400 })
    }

    const evoPatch = tryNormalizeEvolutionWebhookPayload(bodyRaw)
    const body =
      evoPatch && typeof bodyRaw === 'object'
        ? ({
            ...bodyRaw,
            data: {
              ...(typeof (bodyRaw as Record<string, unknown>).data === 'object' &&
              (bodyRaw as Record<string, unknown>).data !== null
                ? ((bodyRaw as Record<string, unknown>).data as Record<string, unknown>)
                : {}),
              ...evoPatch,
            },
          } as Record<string, unknown>)
        : (bodyRaw as Record<string, unknown>)

    const rawInner = body.data
    const data = (typeof rawInner === 'object' && rawInner !== null ? rawInner : body) as Record<string, unknown>

    const serializedFrom = (idField: unknown): unknown => {
      if (idField && typeof idField === 'object' && '_serialized' in (idField as object)) {
        return (idField as { _serialized?: unknown })._serialized
      }
      return undefined
    }
    const inboundMessageId =
      data.messageId ??
      serializedFrom(data.id) ??
      data.id ??
      body.messageId ??
      serializedFrom(body.id) ??
      body.id
    const clientId = data.clientId || body.clientId
    const from = data.from || data.phone || body.from || body.phone
    const message = data.message ?? data.text ?? body.message ?? body.text ?? data.body ?? body.body
    const fromMe = Boolean(data.fromMe ?? body.fromMe ?? false)
    const senderName =
      data.pushName ?? data.senderName ?? data.contactName ?? body.pushName ?? body.senderName ?? body.contactName
    const senderAvatarUrl =
      data.profilePicUrl ??
      data.profilePictureUrl ??
      data.profilePhotoUrl ??
      data.profilePhoto ??
      data.contactPhoto ??
      body.profilePicUrl ??
      body.profilePictureUrl ??
      body.profilePhotoUrl ??
      body.profilePhoto ??
      body.contactPhoto

    if (!clientId || !from) {
      console.warn('[WhatsApp Webhook] Payload sem clientId ou from:', JSON.stringify(body).slice(0, 200))
      return NextResponse.json({ error: 'clientId e from são obrigatórios' }, { status: 400 })
    }

    const salesReply = await registerSalesInboundReply({
      clientId: String(clientId),
      from: String(from),
      message: typeof message === 'string' ? message : null,
      fromMe,
    }).catch(() => null)
    if (salesReply?.handled) {
      if (!fromMe && typeof message === 'string' && message.trim()) {
        const agentPayload = {
          inboundMessage: message,
          pushName: typeof senderName === 'string' ? senderName : null,
        }
        if (salesReply.contactId) {
          await handleSalesAutonomousAgent({
            contactId: salesReply.contactId,
            ...agentPayload,
          }).catch((err) => {
            console.warn('[WhatsApp Webhook] Agente autônomo comercial (lead) falhou:', err)
          })
        } else if (salesReply.reason === 'prospect_inbound' && salesReply.prospectPhone) {
          await handleSalesAutonomousProspectAgent({
            phone: salesReply.prospectPhone,
            ...agentPayload,
          }).catch((err) => {
            console.warn('[WhatsApp Webhook] Agente autônomo comercial (prospect) falhou:', err)
          })
        }
      }
      return NextResponse.json(
        {
          received: true,
          reply: false,
          salesLeadReplyTracked: true,
          salesReason: salesReply.reason,
        },
        { status: 200 }
      )
    }

    const fromForStatus = String(
      typeof from === 'object' && from && '_serialized' in from
        ? (from as { _serialized?: string })._serialized
        : from
    )
    if (fromForStatus.toLowerCase().includes('status@broadcast')) {
      console.log('[WhatsApp Webhook] Ignorando mensagem de status - não processar')
      return NextResponse.json({ received: true, reply: false, reason: 'status_ignored' }, { status: 200 })
    }

    // Só processar conversas privadas 1:1 — ignorar grupos, comunidades e newsletters
    if (!isPrivateWhatsAppChat(fromForStatus)) {
      const kind = classifyWhatsAppContactId(fromForStatus)
      console.log(`[WhatsApp Webhook] Ignorando mensagem não-privada (${kind}):`, redactWhatsAppContactIdForLog(fromForStatus))
      return NextResponse.json({ received: true, reply: false, reason: `non_private_chat_ignored:${kind}` }, { status: 200 })
    }

    const pickFirstNonEmptyString = (...vals: unknown[]): string => {
      for (const v of vals) {
        if (typeof v === 'string' && v.trim()) return v.trim()
      }
      return ''
    }
    const waSerializedAddress = (field: unknown): string => {
      if (field && typeof field === 'object' && '_serialized' in (field as object)) {
        return String((field as { _serialized?: string })._serialized || '').trim()
      }
      return String(field ?? '').trim()
    }
    const dataRec = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>
    const bodyRec = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
    const rawOutboundPeerHint = pickFirstNonEmptyString(
      dataRec.to,
      dataRec.chatId,
      bodyRec.to,
      bodyRec.chatId
    )
    const inboundAddr = waSerializedAddress(from)
    const outboundPeerAddr = rawOutboundPeerHint ? waSerializedAddress(rawOutboundPeerHint) : ''
    /**
     * Eco enviado pela loja:
     * - Evolution/Baileys: `key.remoteJid` (normalizado em `from`) já é o chat do cliente.
     * - Legado: alguns webhooks mandam o cliente em `to`/`chatId`.
     */
    const peerForConversation = fromMe
      ? (evoPatch ? inboundAddr : outboundPeerAddr || inboundAddr)
      : inboundAddr

    console.log('[WhatsApp Webhook] Chamada recebida', { clientId, from: String(from).slice(-4), msg: String(message).slice(0, 80) })

    const tenant = await prisma.tenant.findFirst({
      where: { whatsappClientId: clientId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        isBlocked: true,
        blockedReason: true,
        whatsappEnabled: true,
        whatsappBotActive: true,
        whatsappAudioResponses: true,
        whatsappWebhookUrl: true,
        whatsappBotToken: true,
        whatsappAgentName: true,
        brandArticlePreposition: true,
        operatingHours: {
          select: { dayOfWeek: true, isOpen: true, openTime: true, closeTime: true },
        },
      },
    })

    if (!tenant) {
      console.warn('[WhatsApp Webhook] Tenant não encontrado para clientId:', clientId)
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }
    if (isSubscriptionAccountBlocked(tenant)) {
      return NextResponse.json({ received: true, reply: false, reason: 'subscription_blocked' }, { status: 200 })
    }

    const planCaps = await getTenantCapabilities(tenant.id)

    if (!tenant.whatsappEnabled) {
      return NextResponse.json({
        received: true,
        reply: false,
        reason: 'Bot inativo',
        whatsappEnabled: false,
        skipAutoReply: true,
      })
    }

    if (planCaps.whatsappFullAgent && tenant.whatsappBotActive === false) {
      return NextResponse.json({
        received: true,
        reply: false,
        reason: 'Bot inativo',
        whatsappBotActive: false,
        skipAutoReply: true,
      })
    }

    if (!tenant.whatsappWebhookUrl || !tenant.whatsappBotToken) {
      console.warn('[WhatsApp Webhook] Bot não configurado para tenant:', tenant.id)
      return NextResponse.json({ received: true, reply: false })
    }

    const sourceContact = peerForConversation || inboundAddr || String(from || '')
    const toPhone = sourceContact.includes('@')
      ? sourceContact
      : (() => {
          let normalized = sourceContact.replace(/\D/g, '')
          if (normalized.startsWith('0')) normalized = normalized.slice(1)
          if (!normalized.startsWith('55') && normalized.length >= 10) normalized = `55${normalized}`
          return normalized
        })()

    logWhatsAppEvent('inbound_contact_shape', {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      contactKind: classifyWhatsAppContactId(toPhone),
      contactRedacted: redactWhatsAppContactIdForLog(toPhone),
    })

    if (!planCaps.whatsappFullAgent && !fromMe) {
      await writeAuditEvent({
        tenantId: tenant.id,
        contactId: toPhone,
        event: 'plan_status_only_suppressed',
        inboundMessageId: String(inboundMessageId || '').trim() || null,
      })
      return NextResponse.json(
        { received: true, reply: false, mode: 'plan_status_only', skipAutoReply: true },
        { status: 200 }
      )
    }

    if (fromMe) {
      const outText = typeof message === 'string' ? String(message).trim() : ''
      if (tenant.whatsappEnabled) {
        const echoIntegration = outText
          ? await wasLikelySentByIntegration(tenant.id, toPhone, outText).catch(() => false)
          : false
        if (!echoIntegration) {
          await activateWhatsAppHumanHandoff(tenant.id, toPhone).catch((err) =>
            console.warn('[WhatsApp Webhook] Falha ao marcar handoff (eco humano / outro app):', err)
          )
        }
        if (outText && !echoIntegration) {
          await storeWhatsAppMessage({
            tenantId: tenant.id,
            contactId: toPhone,
            contactName: typeof senderName === 'string' ? senderName : null,
            avatarUrl: typeof senderAvatarUrl === 'string' ? senderAvatarUrl : null,
            direction: 'OUT',
            body: outText,
            messageType: 'TEXT',
            status: 'SENT',
            providerMessageId: String(inboundMessageId || '').trim() || null,
          }).catch((err) => console.warn('[WhatsApp Webhook] Erro ao salvar OUT fromMe:', err))
        }
      }
      return NextResponse.json({ received: true, reply: false, reason: 'outbound_echo' }, { status: 200 })
    }

    let msg = String(message ?? '').trim()
    let inboundStoreMessageType = 'TEXT'
    const providerInboundId = String(inboundMessageId || '').trim() || null
    /** Só incrementar DEPOIS do lock: senão um 2º webhook (fila ocupada) invalida o envio multi-parte do 1º. */
    const conversationKey = `${tenant.id}:${toPhone}`
    let intent = classifyInboundIntent(msg)
    let lockToken: string | null = null

    const dedupeKey = buildInboundDedupeKey(tenant.id, toPhone, inboundMessageId)
    cleanupInboundDedupMaps()
    if (dedupeKey) {
      const ac = await tryAcquireInboundDedupe(dedupeKey, INBOUND_DEDUP_TTL_MS)
      if (ac === 'processed') {
        return NextResponse.json({ received: true, reply: false, reason: 'inbound_dedup_processed' }, { status: 200 })
      }
      if (ac === 'inflight') {
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'inbound_dedup_inflight',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json({ received: true, reply: false, reason: 'inbound_dedup_inflight' }, { status: 200 })
      }
    }

    if (providerInboundId) {
      const alreadyProcessedInbound = await prisma.whatsAppMessage.findFirst({
        where: {
          tenantId: tenant.id,
          direction: 'IN',
          providerMessageId: providerInboundId,
        },
        select: { id: true },
      })
      if (alreadyProcessedInbound) {
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        logWhatsAppEvent('inbound_dedup_db', {
          tenantId: tenant.id,
          contactId: toPhone,
          inboundMessageId: providerInboundId,
        })
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'inbound_dedup_db',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json({ received: true, reply: false, reason: 'inbound_dedup_db' }, { status: 200 })
      }
    }

    lockToken = await acquireConversationLock(tenant.id, toPhone)
    if (!lockToken) {
      await releaseInboundDedupeProcessing(dedupeKey)
      await writeAuditEvent({
        tenantId: tenant.id,
        contactId: toPhone,
        event: 'conversation_lock_busy',
        inboundMessageId: providerInboundId,
        intent,
      })
      return NextResponse.json({ received: true, reply: false, reason: 'conversation_lock_busy' }, { status: 200 })
    }

    const requestSeq = await conversationSequenceBegin(conversationKey)
    const isLatestConversationRequest = () => conversationSequenceIsLatest(conversationKey, requestSeq)

    if (!msg) {
      const resolvedInbound = await withWhatsAppTypingWhile(tenant.id, toPhone, () =>
        resolveInboundUserMessageForAgent({
          messageField: message,
          fromMe: false,
          rawBody: body,
          tenantId: tenant.id,
          contactId: toPhone,
          whatsappClientId: String(clientId),
          whatsappWebhookUrl: tenant.whatsappWebhookUrl,
          whatsappAudioResponses: tenant.whatsappAudioResponses,
        })
      )
      if (resolvedInbound.kind === 'audio_transcribed') {
        logWhatsAppEvent('inbound_audio_transcribed', {
          tenantId: tenant.id,
          contactId: toPhone,
          inboundMessageId: providerInboundId,
          textLength: resolvedInbound.text.length,
        })
        msg = resolvedInbound.text
        inboundStoreMessageType = resolvedInbound.messageType
        intent = classifyInboundIntent(msg)
      } else if (resolvedInbound.kind === 'audio_failed') {
        logWhatsAppEvent('inbound_audio_transcription_failed', {
          tenantId: tenant.id,
          contactId: toPhone,
          reason: resolvedInbound.reason,
          inboundMessageId: providerInboundId,
        })
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'audio_transcription_failed',
          inboundMessageId: providerInboundId,
          intent,
          payload: { reason: resolvedInbound.reason },
        })
        const sendAndStoreAudioFail = async (text: string) => {
          const safeInboundKey = String(inboundMessageId || '').trim() || `fallback-${randomUUID()}`
          const dedupeBase = `wa-webhook:${tenant.id}:${toPhone}:${safeInboundKey}:audio-fail`
          const sent = await sendWhatsAppMessage(tenant.id, toPhone, text, {
            splitLongMessages: false,
            delay: pickOutboundMessageGapMs(),
            idempotencyKeyBase: dedupeBase,
          })
          if (sent.success) {
            await storeWhatsAppMessage({
              tenantId: tenant.id,
              contactId: toPhone,
              contactName: typeof senderName === 'string' ? senderName : null,
              avatarUrl: typeof senderAvatarUrl === 'string' ? senderAvatarUrl : null,
              direction: 'OUT',
              body: text,
              messageType: 'TEXT',
              status: 'SENT',
              providerMessageId: null,
            }).catch(() => null)
          }
          return sent.success
        }
        await sendAndStoreAudioFail(resolvedInbound.userReply)
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await releaseConversationLock(tenant.id, toPhone, lockToken)
        return NextResponse.json(
          { received: true, reply: true, mode: 'audio_transcription_failed' },
          { status: 200 }
        )
      }
    }

    const sendAndStore = async (
      text: string,
      options?: { delay?: number; splitLongMessages?: boolean; idempotencySuffix?: string }
    ) => {
      if (!(await isLatestConversationRequest())) {
        logWhatsAppEvent('outbound_skipped_stale_request', {
          tenantId: tenant.id,
          contactId: toPhone,
          inboundMessageId: providerInboundId,
          suffix: options?.idempotencySuffix || 'default',
        })
        return false
      }
      const safeInboundKey = String(inboundMessageId || '').trim() || `fallback-${randomUUID()}`
      const dedupeBase = `wa-webhook:${tenant.id}:${toPhone}:${safeInboundKey}:${options?.idempotencySuffix || 'default'}`
      const sent = await sendWhatsAppMessage(tenant.id, toPhone, text, {
        splitLongMessages: options?.splitLongMessages ?? true,
        delay: options?.delay !== undefined ? options.delay : pickOutboundMessageGapMs(),
        idempotencyKeyBase: dedupeBase,
      })
      if (sent.success) {
        await storeWhatsAppMessage({
          tenantId: tenant.id,
          contactId: toPhone,
          contactName: typeof senderName === 'string' ? senderName : null,
          avatarUrl: typeof senderAvatarUrl === 'string' ? senderAvatarUrl : null,
          direction: 'OUT',
          body: text,
          messageType: 'TEXT',
          status: 'SENT',
          providerMessageId: null,
        }).catch((err) => console.warn('[WhatsApp Webhook] Erro ao salvar mensagem OUT:', err))
      }
      return sent.success
    }

    const sendAiReplyHumanized = async (text: string, suffixBase: string) => {
      let outgoing = text
      if (
        outgoing !== WHATSAPP_AI_SUPPRESS_OUTBOUND &&
        outgoing !== WHATSAPP_AI_SUPPRESS_STORE_CLOSED &&
        outgoing !== WHATSAPP_AI_SUPPRESS_STORE_PAUSED
      ) {
        outgoing = await resolveWhatsAppMenuPlaceholdersForOutbound({
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          contactId: toPhone,
          text: outgoing,
        })
      }
      const blocks = splitAiReplyIntoHumanBlocks(outgoing)
      if (blocks.length <= 1) {
        return sendAndStore(outgoing, {
          splitLongMessages: false,
          idempotencySuffix: suffixBase,
        })
      }

      let allSent = true
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i]
        const sent = await sendAndStore(block, {
          splitLongMessages: false,
          idempotencySuffix: `${suffixBase}-${i + 1}`,
        })
        if (!sent) {
          allSent = false
          break
        }
      }
      return allSent
    }

    const automatedPeer = await evaluateInboundAutomatedPeerSuppression({
      tenantId: tenant.id,
      contactId: toPhone,
      message: msg,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
    })
    if (automatedPeer.suppress && automatedPeer.reason) {
      logWhatsAppEvent('inbound_suppressed_automated_peer', {
        tenantId: tenant.id,
        contactId: toPhone,
        reason: automatedPeer.reason,
        inboundMessageId: providerInboundId,
        intent,
      })
      await writeAuditEvent({
        tenantId: tenant.id,
        contactId: toPhone,
        event: 'automated_peer_suppressed',
        inboundMessageId: providerInboundId,
        intent,
        payload: { reason: automatedPeer.reason },
      })
      try {
        await storeWhatsAppMessage({
          tenantId: tenant.id,
          contactId: toPhone,
          contactName: typeof senderName === 'string' ? senderName : null,
          avatarUrl: typeof senderAvatarUrl === 'string' ? senderAvatarUrl : null,
          direction: 'IN',
          body: msg,
          messageType: 'TEXT',
          providerMessageId: providerInboundId,
        })
      } catch (err) {
        if (providerInboundId && isPrismaUniqueError(err)) {
          await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
          await releaseConversationLock(tenant.id, toPhone, lockToken)
          logWhatsAppEvent('inbound_dedup_unique_conflict', {
            tenantId: tenant.id,
            contactId: toPhone,
            inboundMessageId: providerInboundId,
          })
          return NextResponse.json({ received: true, reply: false, reason: 'inbound_dedup_unique_conflict' }, { status: 200 })
        }
        console.warn('[WhatsApp Webhook] Erro ao salvar mensagem IN (peer suprimido):', err)
      }
      await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
      await releaseConversationLock(tenant.id, toPhone, lockToken)
      return NextResponse.json(
        { received: true, reply: false, reason: 'automated_peer_suppressed', detail: automatedPeer.reason },
        { status: 200 }
      )
    }

    const getSaoPauloDayRange = () => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date())
      const y = parts.find((p) => p.type === 'year')?.value || '1970'
      const m = parts.find((p) => p.type === 'month')?.value || '01'
      const d = parts.find((p) => p.type === 'day')?.value || '01'
      const start = new Date(`${y}-${m}-${d}T00:00:00-03:00`)
      const end = new Date(`${y}-${m}-${d}T23:59:59.999-03:00`)
      return { start, end }
    }

    /** ContactIds alinhados ao mesmo cliente (JID/@lid/dígitos) para gravar pref após saudação. */
    let welcomeExpandedContactIds: string[] = [toPhone]
    let isFirstInboundToday = false
    if (msg) {
      const dayRange = getSaoPauloDayRange()
      const welcomeDecision = await shouldOfferFirstContactWelcomeBundle({
        tenantId: tenant.id,
        contactId: toPhone,
        dayRange,
      })
      welcomeExpandedContactIds = welcomeDecision.expandedContactIds
      isFirstInboundToday = welcomeDecision.shouldOffer

      try {
        await storeWhatsAppMessage({
          tenantId: tenant.id,
          contactId: toPhone,
          contactName: typeof senderName === 'string' ? senderName : null,
          avatarUrl: typeof senderAvatarUrl === 'string' ? senderAvatarUrl : null,
          direction: 'IN',
          body: msg,
          messageType: inboundStoreMessageType,
          providerMessageId: providerInboundId,
        })
      } catch (err) {
        if (providerInboundId && isPrismaUniqueError(err)) {
          await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
          await releaseConversationLock(tenant.id, toPhone, lockToken)
          logWhatsAppEvent('inbound_dedup_unique_conflict', {
            tenantId: tenant.id,
            contactId: toPhone,
            inboundMessageId: providerInboundId,
          })
          return NextResponse.json({ received: true, reply: false, reason: 'inbound_dedup_unique_conflict' }, { status: 200 })
        }
        console.warn('[WhatsApp Webhook] Erro ao salvar mensagem IN:', err)
      }
    }

    if (!msg) {
      await releaseInboundDedupeProcessing(dedupeKey)
      await releaseConversationLock(tenant.id, toPhone, lockToken)
      return NextResponse.json({ received: true, reply: false, reason: 'empty_message' }, { status: 200 })
    }

    const humanHandoffMuted = await isWhatsAppHumanHandoffActiveForContact(tenant.id, toPhone)

    if (await isWhatsAppAgentBlockedForContact(tenant.id, toPhone)) {
      await releaseInboundDedupeProcessing(dedupeKey)
      await releaseConversationLock(tenant.id, toPhone, lockToken)
      return NextResponse.json({ received: true, reply: false, reason: 'contact_blocked' }, { status: 200 })
    }

    // Primeira interação do dia: saudação em duas etapas (mensagens separadas).
    // Se a mensagem já contém intenção de pedido, a IA também responde ao pedido após a saudação.
    if (isFirstInboundToday && !humanHandoffMuted) {
      // Loja fechada: nunca enviar saudação + cardápio — apenas avisar o fechamento
      const storeOpenNowForFirstContact = isStoreOpenNow(tenant.operatingHours ?? [])
      if (!storeOpenNowForFirstContact) {
        const nextOpening = computeNextOpeningPortuguese(tenant.operatingHours ?? [])
        const hour = Number(
          new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            hour: '2-digit',
            hour12: false,
          }).format(new Date())
        )
        const greet = hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite'
        const closedMsg = nextOpening
          ? `${greet}! A *${tenant.name}* está fechada no momento. 🔒\n\nVoltamos ${nextOpening}. Pode nos mandar mensagem quando reabrirmos! 😊`
          : `${greet}! A *${tenant.name}* está fechada no momento. 🔒\n\nAssim que reabrirmos, ficamos à disposição por aqui!`
        const sentClosed = await sendAndStore(closedMsg, {
          splitLongMessages: false,
          idempotencySuffix: 'first-contact-closed',
        })
        if (sentClosed) await persistWelcomeBundleSentForToday(tenant.id, welcomeExpandedContactIds)
        await notifyStoreClosedReplyDelivered(tenant.id, toPhone)
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await releaseConversationLock(tenant.id, toPhone, lockToken)
        return NextResponse.json({ received: true, reply: true, mode: 'first_contact_store_closed' }, { status: 200 })
      }

      const greeting = (() => {
        const hour = Number(
          new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            hour: '2-digit',
            hour12: false,
          }).format(new Date())
        )
        if (hour >= 5 && hour < 12) return 'Bom dia'
        if (hour >= 12 && hour < 18) return 'Boa tarde'
        return 'Boa noite'
      })()
      let menuUrl = buildMenuUrlWithWhatsAppPhone(tenant.slug, toPhone)
      if (!menuUrl.includes('?wa=')) {
        const memPhone = await prisma.whatsAppCustomerMemory.findUnique({
          where: { tenantId_contactId: { tenantId: tenant.id, contactId: toPhone } },
          select: { phone: true },
        })
        if (memPhone?.phone?.trim()) {
          menuUrl = buildMenuUrlWithBrazilDigits(tenant.slug, memPhone.phone)
        }
      }
      const msg1 = `${greeting}! ${agentIntroductionPhrase(tenant.whatsappAgentName ?? '', tenant.name, tenant.brandArticlePreposition)}.`

      const sentMsg1 = await sendAndStore(msg1, {
        splitLongMessages: false,
        idempotencySuffix: 'first-contact-1',
      })
      if (sentMsg1) await persistWelcomeBundleSentForToday(tenant.id, welcomeExpandedContactIds)

      // Processar asincronamente o delay + cardápio + orientação curta.
      void (async () => {
        const maybeMarkStoreClosedSilenceAfterWelcome = async (welcomeBundleOk: boolean) => {
          if (welcomeBundleOk) await notifyStoreClosedReplyDelivered(tenant.id, toPhone)
        }

        if (!(await isLatestConversationRequest())) return
        await sleep(pickOutboundMessageGapMs())
        if (!(await isLatestConversationRequest())) return

        const msg2 = `Cardápio com fotos:\n${menuUrl}`
        const sentMsg2 = await sendAndStore(msg2, {
          splitLongMessages: false,
          idempotencySuffix: 'first-contact-2',
        })
        if (!(await isLatestConversationRequest())) return

        const msg3 = `Para fazer seu pedido, escolha os itens pelo cardápio acima.`
        const sentMsg3 = await sendAndStore(msg3, {
          splitLongMessages: false,
          idempotencySuffix: 'first-contact-3',
        })
        const welcomeBundleOk = sentMsg1 && sentMsg2 && sentMsg3
        if (!(await isLatestConversationRequest())) {
          await maybeMarkStoreClosedSilenceAfterWelcome(welcomeBundleOk)
          return
        }

        await maybeMarkStoreClosedSilenceAfterWelcome(welcomeBundleOk)
      })()
      await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
      await releaseConversationLock(tenant.id, toPhone, lockToken)
      return NextResponse.json({ received: true, reply: true, mode: 'first_contact_of_day' }, { status: 200 })
    }

    try {
      const aiReply = await withWhatsAppTypingWhile(tenant.id, toPhone, () =>
        handleIncomingAiMessage({
          tenantId: tenant.id,
          contactId: toPhone,
          userMessage: msg,
          pushName: typeof senderName === 'string' ? senderName : null,
        })
      )

      if (!(await isLatestConversationRequest())) {
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'stale_request_discarded',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json({ received: true, reply: false, mode: 'stale_request_discarded' }, { status: 200 })
      }

      if (aiReply === WHATSAPP_AI_SUPPRESS_STORE_CLOSED) {
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'store_closed_silence',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json(
          { received: true, reply: false, mode: 'store_closed_silence', skipAutoReply: true },
          { status: 200 }
        )
      }

      if (aiReply === WHATSAPP_AI_SUPPRESS_STORE_PAUSED) {
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'store_paused_silence',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json(
          { received: true, reply: false, mode: 'store_paused_silence', skipAutoReply: true },
          { status: 200 }
        )
      }

      if (aiReply === WHATSAPP_AI_SUPPRESS_OUTBOUND) {
        await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
        await writeAuditEvent({
          tenantId: tenant.id,
          contactId: toPhone,
          event: 'human_handoff_suppressed',
          inboundMessageId: providerInboundId,
          intent,
        })
        return NextResponse.json(
          { received: true, reply: false, mode: 'human_handoff', skipAutoReply: true },
          { status: 200 }
        )
      }

      const sent = await sendAiReplyHumanized(aiReply, 'ai-reply')
      if (sent) await notifyStoreClosedReplyDelivered(tenant.id, toPhone)
      await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
      await writeAuditEvent({
        tenantId: tenant.id,
        contactId: toPhone,
        event: sent ? 'ai_reply_sent' : 'ai_reply_send_failed',
        inboundMessageId: providerInboundId,
        intent,
      })
      return NextResponse.json({ received: true, reply: sent, mode: 'ai' }, { status: 200 })
    } catch (aiError) {
      console.error('[WhatsApp Webhook] Falha no fluxo IA:', aiError)
      await sendWhatsAppTypingIndicator(tenant.id, toPhone).catch(() => {})
      let fallbackMenuUrl = buildMenuUrlWithWhatsAppPhone(tenant.slug, toPhone)
      if (!fallbackMenuUrl.includes('?wa=')) {
        const memPhone = await prisma.whatsAppCustomerMemory.findUnique({
          where: { tenantId_contactId: { tenantId: tenant.id, contactId: toPhone } },
          select: { phone: true },
        })
        if (memPhone?.phone?.trim()) {
          fallbackMenuUrl = buildMenuUrlWithBrazilDigits(tenant.slug, memPhone.phone)
        }
      }
      const welcomeExpand = await expandContactIdsForWelcomeDetection(tenant.id, toPhone)
      const hasRecentLinkedOrder = await hasRecentMenuOrLinkedOrderContext(tenant.id, toPhone, welcomeExpand)
      const fallback = buildSafeFallbackMessage({
        intent,
        tenantName: tenant.name,
        menuUrl: fallbackMenuUrl,
        instabilityMessage: buildInstabilityMessage(tenant.name),
        hasRecentLinkedOrder,
      })
      const sent = await sendAiReplyHumanized(fallback, 'fallback')
      if (sent) await notifyStoreClosedReplyDelivered(tenant.id, toPhone)
      await markInboundDedupeProcessed(dedupeKey, INBOUND_DEDUP_TTL_MS)
      await writeAuditEvent({
        tenantId: tenant.id,
        contactId: toPhone,
        event: sent ? 'fallback_sent' : 'fallback_send_failed',
        inboundMessageId: providerInboundId,
        intent,
      })
      return NextResponse.json({ received: true, reply: sent, mode: 'fallback_instability' }, { status: 200 })
    } finally {
      await releaseConversationLock(tenant.id, toPhone, lockToken)
    }
  } catch (error) {
    // limpeza best-effort: no erro global não temos chave local aqui.
    console.error('[WhatsApp Webhook] Erro:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
