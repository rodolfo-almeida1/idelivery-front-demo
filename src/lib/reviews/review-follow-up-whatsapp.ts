import { OrderSource, OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import {
  agentDisplayName,
  normalizeAgentPersonality,
  normalizeEmojiUsage,
  type WhatsAppAgentPersonality,
  type WhatsAppEmojiUsage,
} from '@/lib/whatsapp/agent-settings'
import { brandFromStorePhrase, normalizeBrandArticlePreposition } from '@/lib/menu/brand-article'

export const REVIEW_FOLLOW_UP_CHANNEL = 'WHATSAPP_REVIEW_FOLLOW_UP'
export const REVIEW_FOLLOW_UP_DELAY_MS = 10 * 60 * 1000

function firstName(fullName: string): string {
  return String(fullName || '').trim().split(/\s+/)[0] || 'Cliente'
}

function variantIndex(seed: string, count: number): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return count > 0 ? h % count : 0
}

function withEmoji(text: string, emoji: WhatsAppEmojiUsage): string {
  if (emoji === 'NEVER') {
    return text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/  +/g, ' ').trim()
  }
  return text
}

export function generateReviewFollowUpMessage(input: {
  customerName: string
  orderNumber: string
  storeName: string
  agentName?: string | null
  personality?: string | null
  emojiUsage?: string | null
  brandArticlePreposition?: string | null
  orderId?: string
}): string {
  const name = firstName(input.customerName)
  const agent = agentDisplayName(input.agentName, input.storeName)
  const store = String(input.storeName || '').trim()
  const brandPrep = normalizeBrandArticlePreposition(input.brandArticlePreposition)
  const storePhrase = store ? brandFromStorePhrase(store, brandPrep) : 'da loja'
  const personality = normalizeAgentPersonality(input.personality)
  const emoji = normalizeEmojiUsage(input.emojiUsage)
  const idx = variantIndex(input.orderId || input.orderNumber, 3)

  const templates: Record<WhatsAppAgentPersonality, string[]> = {
    HAPPY_POLITE: [
      `Oi, ${name}! 😊 Aqui é ${agent}, ${storePhrase}.\n\nSeu pedido *#${input.orderNumber}* já deve ter chegado... me conta: o que você achou? Gostou de tudo?\n\nSeu feedback faz muita diferença pra gente. Obrigada desde já por dividir com a gente! 💙`,
      `Olá, ${name}! Sou ${agent}, ${storePhrase}. ✨\n\nPassando pra saber como foi o pedido *#${input.orderNumber}*. Ficou do jeito que você esperava?\n\nQualquer detalhe que você compartilhar nos ajuda muito. Muito obrigada pelo seu tempo!`,
      `Oi, ${name}! Tudo bem? ${agent} aqui, ${storePhrase}. 😊\n\nQueria ouvir você sobre o pedido *#${input.orderNumber}* — o que achou da experiência?\n\nAgradeço de coração qualquer feedback. Conta com a gente!`,
    ],
    INFORMAL: [
      `E aí, ${name}! 👋 Sou ${agent} aqui ${storePhrase}.\n\nCurtiu o pedido *#${input.orderNumber}*? Conta pra gente o que achou!\n\nSeu feedback vale ouro — valeu demais por responder! 🙌`,
      `Opa, ${name}! ${agent} por aqui, ${storePhrase}. 😄\n\nComo foi o *#${input.orderNumber}*? Bateu a expectativa?\n\nQualquer coisa a gente quer ouvir. Brigadão desde já!`,
      `Fala, ${name}! Aqui é ${agent}, ${storePhrase}.\n\nPassando rapidinho pra saber: gostou do pedido *#${input.orderNumber}*?\n\nManda ver no feedback — a gente lê tudo com carinho! 🤝`,
    ],
    FORMAL: [
      `Olá, ${name}. Sou ${agent}, ${storePhrase}.\n\nGostaríamos de saber sua opinião sobre o pedido *#${input.orderNumber}*. Como foi sua experiência?\n\nAgradecemos antecipadamente pelo seu retorno — ele nos ajuda a melhorar o atendimento.`,
      `Prezado(a) ${name}, aqui é ${agent}, ${storePhrase}.\n\nPermita-nos perguntar: o pedido *#${input.orderNumber}* atendeu às suas expectativas?\n\nFicamos gratos por qualquer comentário que possa compartilhar.`,
      `Olá, ${name}. ${agent}, ${storePhrase}.\n\nBuscamos sempre aprimorar nosso serviço. Poderia nos contar como foi o pedido *#${input.orderNumber}*?\n\nAgradecemos sinceramente pelo seu feedback.`,
    ],
  }

  return withEmoji(templates[personality][idx] ?? templates.HAPPY_POLITE[0], emoji)
}

export async function scheduleReviewFollowUpWhatsApp(
  orderId: string,
  tenantId: string
): Promise<void> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      reviewWhatsappFollowUpEnabled: true,
      whatsappEnabled: true,
      whatsappBotActive: true,
    },
  })
  if (!tenant?.reviewWhatsappFollowUpEnabled) return
  if (!tenant.whatsappEnabled || tenant.whatsappBotActive === false) return

  const order = await prisma.order.findFirst({
    where: { id: orderId, tenantId },
    select: {
      id: true,
      status: true,
      customerPhone: true,
      orderSource: true,
    },
  })
  if (!order || order.status !== OrderStatus.DELIVERED) return
  if (!order.customerPhone?.trim()) return
  if (
    order.orderSource === OrderSource.IFOOD ||
    order.orderSource === OrderSource.QUERO_DELIVERY
  ) {
    return
  }

  const runAfter = new Date(Date.now() + REVIEW_FOLLOW_UP_DELAY_MS)
  const idempotencyKey = `wa:review-follow-up:${orderId}`

  try {
    await prisma.outboundIntegrationJob.create({
      data: {
        tenantId,
        orderId,
        channel: REVIEW_FOLLOW_UP_CHANNEL,
        payload: {},
        priority: 3,
        idempotencyKey,
        status: 'PENDING',
        maxAttempts: 6,
        runAfter,
      },
    })
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') {
      return
    }
    throw e
  }
}

export async function sendReviewFollowUpWhatsApp(job: {
  tenantId: string
  orderId: string | null
}): Promise<boolean> {
  if (!job.orderId) return true

  const [tenant, order, existingReview] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: job.tenantId },
      select: {
        name: true,
        reviewWhatsappFollowUpEnabled: true,
        whatsappEnabled: true,
        whatsappBotActive: true,
        whatsappAgentName: true,
        whatsappAgentPersonality: true,
        whatsappEmojiUsage: true,
        brandArticlePreposition: true,
      },
    }),
    prisma.order.findFirst({
      where: { id: job.orderId, tenantId: job.tenantId },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        status: true,
        orderSource: true,
      },
    }),
    prisma.review.findUnique({
      where: { orderId: job.orderId },
      select: { id: true },
    }),
  ])

  if (!tenant?.reviewWhatsappFollowUpEnabled) return true
  if (!tenant.whatsappEnabled || tenant.whatsappBotActive === false) return true
  if (!order || order.status !== OrderStatus.DELIVERED) return true
  if (existingReview) return true
  if (!order.customerPhone?.trim()) return true
  if (
    order.orderSource === OrderSource.IFOOD ||
    order.orderSource === OrderSource.QUERO_DELIVERY
  ) {
    return true
  }

  const message = generateReviewFollowUpMessage({
    customerName: order.customerName ?? '',
    orderNumber: order.orderNumber,
    storeName: tenant.name,
    agentName: tenant.whatsappAgentName,
    personality: tenant.whatsappAgentPersonality,
    emojiUsage: tenant.whatsappEmojiUsage,
    brandArticlePreposition: tenant.brandArticlePreposition,
    orderId: order.id,
  })

  const result = await sendWhatsAppMessage(job.tenantId, order.customerPhone, message, {
    orderId: order.id,
    orderNumber: order.orderNumber,
    splitLongMessages: false,
    idempotencyKeyBase: `review-follow-up:${order.id}`,
  })

  return result.success
}

/** Cancela pesquisa pós-entrega agendada se o pedido for cancelado antes do envio. */
export async function cancelPendingReviewFollowUpForOrder(orderId: string): Promise<void> {
  await prisma.outboundIntegrationJob.updateMany({
    where: {
      orderId,
      channel: REVIEW_FOLLOW_UP_CHANNEL,
      status: 'PENDING',
    },
    data: {
      status: 'DONE',
      lastError: 'cancelled: pedido cancelado',
    },
  })
}
