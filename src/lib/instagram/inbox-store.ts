import { prisma } from '@/lib/prisma/client'
import type { InstagramIntegrationConfig } from '@/lib/integrations/meta/instagram-client'

export type NormalizedInstagramInboundMessage = {
  integration: InstagramIntegrationConfig
  senderId: string
  recipientId: string
  text: string
  providerMessageId?: string | null
  timestamp?: number | null
  rawPayload: unknown
}

function inferLeadScore(message: string) {
  const text = message.toLowerCase()
  let score = 10
  if (/\b(preço|preco|valor|plano|mensalidade|custa|quanto|investimento)\b/.test(text)) score += 25
  if (/\b(demo|demonstração|demonstracao|teste|grátis|gratis|7 dias|começar|comecar|contratar|quero|aceito|topo|bora|assinar)\b/.test(text)) score += 35
  if (/\b(restaurante|hamburgueria|pizzaria|delivery|loja|lanchonete|açaí|acai|pastelaria|sushi|bar|cafeteria)\b/.test(text)) score += 15
  if (/\b(whatsapp|instagram|pedido|pedidos|cardápio|cardapio|atendimento|cliente|clientes|promoção|promocao|fidelidade|cashback)\b/.test(text)) score += 10
  if (/\b(já uso|ja uso|já usei|ja usei|uso|usei|nunca usei|não uso|nao uso|cardápio digital|cardapio digital|cardápio online|cardapio online)\b/.test(text)) score += 12
  if (/\b(perco|perdendo|bagunça|bagunca|demora|manual|sozinho|sem tempo|não dou conta|nao dou conta)\b/.test(text)) score += 18
  if (/\b(caro|carinho|pensar|depois|já tenho|ja tenho|sou pequeno|sou pequena)\b/.test(text)) score += 8
  if (/\b(whats|zap|telefone|contato|consultor|vendedor|humano|me chama|chamar|estabelecimento|restaurante se chama|loja se chama)\b/.test(text)) score += 35
  return Math.min(100, score)
}

function leadTierFromScore(score: number) {
  if (score >= 70) return 'HOT'
  if (score >= 40) return 'WARM'
  return 'COLD'
}

export async function persistInstagramInboundMessage(input: NormalizedInstagramInboundMessage) {
  const now = input.timestamp ? new Date(input.timestamp) : new Date()
  const integrationId = input.integration.id
  const tenantId = input.integration.tenantId || null
  const threadId = `${input.recipientId}:${input.senderId}`
  const score = inferLeadScore(input.text)

  const lead = await (prisma as any).instagramLead.upsert({
    where: {
      integrationId_instagramUserId: {
        integrationId,
        instagramUserId: input.senderId,
      },
    },
    create: {
      tenantId,
      integrationId,
      instagramUserId: input.senderId,
      status: score >= 70 ? 'QUALIFIED' : 'NEW',
      leadTier: leadTierFromScore(score),
      score,
      source: 'INSTAGRAM',
      lastContactAt: now,
      rawProfile: { lastRecipientId: input.recipientId },
    },
    update: {
      lastContactAt: now,
      score: { increment: Math.max(1, Math.round(score / 10)) },
      rawProfile: { lastRecipientId: input.recipientId },
    },
  })

  const conversation = await (prisma as any).instagramConversation.upsert({
    where: {
      integrationId_externalThreadId: {
        integrationId,
        externalThreadId: threadId,
      },
    },
    create: {
      tenantId,
      integrationId,
      leadId: lead.id,
      externalThreadId: threadId,
      instagramUserId: input.senderId,
      lastMessageText: input.text,
      lastMessageAt: now,
      unreadCount: 1,
      status: 'AI_ACTIVE',
      metadata: { recipientId: input.recipientId },
    },
    update: {
      leadId: lead.id,
      lastMessageText: input.text,
      lastMessageAt: now,
      unreadCount: { increment: 1 },
      metadata: { recipientId: input.recipientId },
    },
  })

  let message: any = null
  try {
    message = await (prisma as any).instagramMessage.create({
      data: {
        conversationId: conversation.id,
        tenantId,
        direction: 'INBOUND',
        providerMessageId: input.providerMessageId || null,
        body: input.text,
        messageType: 'TEXT',
        status: 'RECEIVED',
        payload: input.rawPayload as any,
        createdAt: now,
      },
    })
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return { lead, conversation, message: null, duplicate: true as const }
    }
    throw error
  }

  await (prisma as any).instagramIntegration.update({
    where: { id: integrationId },
    data: {
      lastMessageAt: now,
      status: input.integration.enabled ? 'CONNECTED' : 'DISABLED',
      lastError: null,
    },
  })

  return { lead, conversation, message, duplicate: false as const }
}

export async function persistInstagramOutboundMessage(input: {
  integration: InstagramIntegrationConfig
  conversationId: string
  body: string
  providerMessageId?: string | null
  rawPayload?: unknown
  success: boolean
  error?: string | null
}) {
  const now = new Date()
  const tenantId = input.integration.tenantId || null

  await (prisma as any).instagramMessage.create({
    data: {
      conversationId: input.conversationId,
      tenantId,
      direction: 'OUTBOUND',
      providerMessageId: input.providerMessageId || null,
      body: input.body,
      messageType: 'TEXT',
      status: input.success ? 'SENT' : 'FAILED',
      payload: input.rawPayload as any,
      createdAt: now,
    },
  })

  await (prisma as any).instagramConversation.update({
    where: { id: input.conversationId },
    data: {
      lastMessageText: input.body,
      lastMessageAt: now,
      unreadCount: 0,
      ...(input.success ? {} : { status: 'FAILED' }),
    },
  })

  if (!input.success) {
    await (prisma as any).instagramIntegration.update({
      where: { id: input.integration.id },
      data: { lastError: input.error || 'Falha ao enviar mensagem Instagram' },
    })
  }
}
