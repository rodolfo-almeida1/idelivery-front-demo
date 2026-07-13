import { OrderSource, OrderStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { chatCompletion } from '@/lib/ai/openai'
import {
  buildBrazilOrderPhoneDigitVariants,
  getBrazilPhoneDigitsForPublicUrl,
  normalizeDigits,
} from '@/lib/utils/brazil-phone'
import { getAllWhatsAppContactKeysForCustomer } from '@/lib/whatsapp/session-order-link'
import { REVIEW_FOLLOW_UP_CHANNEL } from '@/lib/reviews/review-follow-up-whatsapp'

const REVIEW_RESPONSE_WINDOW_MS = 72 * 60 * 60 * 1000

/** Frases típicas da pesquisa pós-entrega enviada pelo agente. */
export const REVIEW_FOLLOW_UP_OUTBOUND_REGEX =
  /\b(o que você achou|o que voce achou|como foi (o|seu) pedido|gostou de tudo|ficou do jeito que você esperava|curtiu o pedido|ouvir você sobre o pedido|experiência sobre o pedido|pedido \*#\d+\* já deve ter chegado|passando pra saber como foi|queria ouvir você sobre|sua opinião sobre o pedido|como foi sua experiência)\b/i

const NON_FEEDBACK_INTENT_REGEX =
  /\b(card[aá]pio|cardapio|menu|quero pedir|fazer pedido|novo pedido|repetir|mesmo pedido|status|cad[eê]|quanto tempo|demora|pix|entregador|motoboy|hor[aá]rio|abre|fecha|cupom|promo)\b/i

const SHORT_ACK_ONLY_REGEX =
  /^(obrigad[oa]|valeu|vlw|brigad[oa]|ok|okay|sim|não|nao|👍|🙏|💙|✅|👌|tudo certo|tudo bem|perfeito!?|show!?|top!?)$/i

const EXPLICIT_RATING_REGEX =
  /\b(?:nota\s*)?([1-5])\s*(?:\/\s*5|de\s*5|estrelas?|stars?)?\b|(?:⭐|★|🌟){1,5}/u

const POSITIVE_FEEDBACK_REGEX =
  /\b(adorei|amei|excelente|maravilhoso|perfeito|delicioso|muito bom|super bom|gostei|top|show|nota\s*10|10\/10|sensacional|incrível|incrivel)\b/i

const NEGATIVE_FEEDBACK_REGEX =
  /\b(ruim|péssim[oa]|pessim[oa]|horrível|horrivel|decepcion|frio|errado|veio errado|atrasou|atrasad|nunca mais|odiei|detestei|reclam)\b/i

const NEUTRAL_FEEDBACK_REGEX =
  /\b(mais ou menos|maisomenos|regular|razoável|razoavel|tava ok|tá ok|ta ok|ok mas|mediocre)\b/i

export function isReviewFollowUpOutboundMessage(body: string): boolean {
  return REVIEW_FOLLOW_UP_OUTBOUND_REGEX.test(String(body || '').trim())
}

function countStarEmojis(text: string): number | null {
  const stars = text.match(/(?:⭐|★|🌟)/gu)
  if (!stars?.length) return null
  return Math.min(5, Math.max(1, stars.length))
}

export function parseRatingFromFeedbackText(text: string): number | null {
  const raw = String(text || '').trim()
  if (!raw) return null

  const starCount = countStarEmojis(raw)
  if (starCount) return starCount

  const explicit = raw.match(EXPLICIT_RATING_REGEX)
  if (explicit) {
    const digit = explicit[1] ? Number(explicit[1]) : countStarEmojis(raw)
    if (digit && digit >= 1 && digit <= 5) return digit
  }

  if (/\bnota\s*10\b|10\/10\b/i.test(raw)) return 5
  if (NEGATIVE_FEEDBACK_REGEX.test(raw)) {
    if (/\b(péssim[oa]|pessim[oa]|horrível|horrivel|nunca mais|odiei)\b/i.test(raw)) return 1
    return 2
  }
  if (NEUTRAL_FEEDBACK_REGEX.test(raw)) return 3
  if (POSITIVE_FEEDBACK_REGEX.test(raw)) {
    if (/\b(adorei|amei|excelente|maravilhoso|perfeito|nota\s*10|10\/10|sensacional|incrível|incrivel)\b/i.test(raw)) {
      return 5
    }
    return 4
  }

  return null
}

function isLikelyReviewFeedbackMessage(text: string): boolean {
  const raw = String(text || '').trim()
  if (raw.length < 2) return false
  if (SHORT_ACK_ONLY_REGEX.test(raw)) return true
  if (NON_FEEDBACK_INTENT_REGEX.test(raw)) return false
  if (parseRatingFromFeedbackText(raw)) return true
  if (raw.length >= 8 && !MENU_PLACEHOLDER.test(raw)) return true
  return false
}

const MENU_PLACEHOLDER = /\b(card[aá]pio|menu)\b/i

async function inferRatingFromFeedbackWithAI(
  text: string,
  tenantId: string
): Promise<{ rating: number; comment: string } | null> {
  try {
    const response = await chatCompletion({
      tenantId,
      usageFeature: 'whatsapp_review_capture',
      model: 'gpt-4o-mini',
      temperature: 0.2,
      maxTokens: 120,
      messages: [
        {
          role: 'system',
          content:
            'Você classifica feedback de cliente sobre pedido de delivery. Retorne APENAS JSON: {"rating":1-5,"comment":"texto curto"}. rating=1 péssimo, 5 excelente. Se não for feedback sobre o pedido, retorne {"rating":0,"comment":""}.',
        },
        { role: 'user', content: text },
      ],
    })
    const parsed = JSON.parse(String(response || '{}').trim()) as {
      rating?: number
      comment?: string
    }
    const rating = Number(parsed.rating)
    if (!rating || rating < 1 || rating > 5) return null
    const comment = String(parsed.comment || text).trim() || text
    return { rating, comment }
  } catch {
    return null
  }
}

async function collectPhoneVariantsForContact(
  tenantId: string,
  contactId: string
): Promise<Set<string>> {
  const variants = new Set<string>()
  const fromWa = getBrazilPhoneDigitsForPublicUrl(contactId)
  if (fromWa) {
    for (const v of buildBrazilOrderPhoneDigitVariants(fromWa)) variants.add(v)
  }
  const mem = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { phone: true },
  })
  if (mem?.phone?.trim()) {
    for (const v of buildBrazilOrderPhoneDigitVariants(mem.phone.trim())) variants.add(v)
  }
  const digits = normalizeDigits(contactId)
  if (digits.length >= 10) {
    for (const v of buildBrazilOrderPhoneDigitVariants(digits)) variants.add(v)
  }
  return variants
}

function orderPhoneMatchesVariants(customerPhone: string | null | undefined, variants: Set<string>): boolean {
  if (!variants.size) return false
  for (const v of buildBrazilOrderPhoneDigitVariants(customerPhone || '')) {
    if (variants.has(v)) return true
  }
  return false
}

async function findOpenReviewFollowUpOrderId(
  tenantId: string,
  contactId: string
): Promise<string | null> {
  const phoneVariants = await collectPhoneVariantsForContact(tenantId, contactId)
  if (!phoneVariants.size) return null

  const since = new Date(Date.now() - REVIEW_RESPONSE_WINDOW_MS)
  const jobs = await prisma.outboundIntegrationJob.findMany({
    where: {
      tenantId,
      channel: REVIEW_FOLLOW_UP_CHANNEL,
      status: 'DONE',
      orderId: { not: null },
      updatedAt: { gte: since },
    },
    orderBy: { updatedAt: 'desc' },
    take: 15,
    select: {
      orderId: true,
      order: {
        select: {
          id: true,
          status: true,
          orderSource: true,
          customerPhone: true,
        },
      },
    },
  })

  for (const job of jobs) {
    const orderId = job.orderId
    const order = job.order
    if (!orderId || !order) continue
    if (order.status !== OrderStatus.DELIVERED) continue
    if (
      order.orderSource === OrderSource.IFOOD ||
      order.orderSource === OrderSource.QUERO_DELIVERY
    ) {
      continue
    }
    if (!orderPhoneMatchesVariants(order.customerPhone, phoneVariants)) continue

    const existing = await prisma.review.findUnique({
      where: { orderId },
      select: { id: true },
    })
    if (existing) continue

    return orderId
  }

  return null
}

async function resolveRating(
  text: string,
  tenantId: string
): Promise<{ rating: number; comment: string } | null> {
  const heuristic = parseRatingFromFeedbackText(text)
  if (heuristic) {
    return { rating: heuristic, comment: text.trim() }
  }

  if (SHORT_ACK_ONLY_REGEX.test(text.trim())) {
    return { rating: 4, comment: text.trim() }
  }

  const ai = await inferRatingFromFeedbackWithAI(text, tenantId)
  if (ai) return ai

  if (text.trim().length >= 12) {
    return { rating: 4, comment: text.trim() }
  }

  return null
}

export type WhatsAppReviewCaptureResult =
  | { captured: false }
  | { captured: true; orderId: string; rating: number; reviewId: string }

/**
 * Converte resposta do cliente à pesquisa pós-entrega em registro formal de Review.
 */
export async function tryCaptureWhatsAppReviewFromInbound(input: {
  tenantId: string
  contactId: string
  userMessage: string
  lastOutboundBody?: string | null
}): Promise<WhatsAppReviewCaptureResult> {
  const userMessage = String(input.userMessage || '').trim()
  if (!userMessage) return { captured: false }

  const tenant = await prisma.tenant.findUnique({
    where: { id: input.tenantId },
    select: { reviewWhatsappFollowUpEnabled: true },
  })
  if (!tenant?.reviewWhatsappFollowUpEnabled) return { captured: false }

  const orderId = await findOpenReviewFollowUpOrderId(input.tenantId, input.contactId)
  if (!orderId) return { captured: false }

  const lastOutbound = String(input.lastOutboundBody || '').trim()
  const outboundWasFollowUp = isReviewFollowUpOutboundMessage(lastOutbound)

  if (!outboundWasFollowUp) {
    const contactKeys = [
      ...new Set(
        [input.contactId, ...(await getAllWhatsAppContactKeysForCustomer(input.tenantId, input.contactId))].filter(
          Boolean
        )
      ),
    ].slice(0, 45)

    const job = await prisma.outboundIntegrationJob.findFirst({
      where: {
        tenantId: input.tenantId,
        orderId,
        channel: REVIEW_FOLLOW_UP_CHANNEL,
        status: 'DONE',
      },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    })
    if (!job) return { captured: false }

    const inboundAfterFollowUp = await prisma.whatsAppMessage.count({
      where: {
        tenantId: input.tenantId,
        direction: 'IN',
        conversation: { contactId: { in: contactKeys } },
        createdAt: { gt: job.updatedAt },
      },
    })
    if (inboundAfterFollowUp > 2) return { captured: false }
  }

  if (!isLikelyReviewFeedbackMessage(userMessage)) return { captured: false }

  const resolved = await resolveRating(userMessage, input.tenantId)
  if (!resolved) return { captured: false }

  try {
    const review = await prisma.review.create({
      data: {
        rating: resolved.rating,
        comment: resolved.comment,
        orderId,
        tenantId: input.tenantId,
        userId: null,
      },
      select: { id: true },
    })
    return { captured: true, orderId, rating: resolved.rating, reviewId: review.id }
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') {
      return { captured: false }
    }
    console.warn('[tryCaptureWhatsAppReviewFromInbound]', e)
    return { captured: false }
  }
}
