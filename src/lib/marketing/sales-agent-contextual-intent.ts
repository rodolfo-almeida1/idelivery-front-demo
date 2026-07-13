/**
 * Intenção contextual do lead comercial (mensagem + última pergunta do agente + perfil).
 */
import { detectCommercialQuestionTopic } from '@/lib/marketing/sales-commercial-knowledge'
import {
  looksLikeClarificationNotConsent,
  looksLikeDeliveryPerKmQuestion,
  looksLikeLogisticsMisconception,
  looksLikePreLaunchOrNewBusiness,
} from '@/lib/marketing/sales-agent-copy'
import {
  detectSalesAgentIntent,
  normalizeInboundText,
  type SalesAgentIntent,
} from '@/lib/marketing/sales-agent-policy'
import type { SalesLeadProfile } from '@/lib/marketing/sales-lead-profile'

export type SalesContextualIntent =
  | SalesAgentIntent
  | 'CLARIFY_PRODUCT'
  | 'DELIVERY_PER_KM_QUESTION'
  | 'NARRATIVE_ANSWER'
  | 'QUAL_ANSWER_ORDERS'
  | 'QUAL_ANSWER_CITY'
  | 'QUAL_ANSWER_PAIN'
  | 'CONSENT_QUALIFICATION'
  | 'SHORT_ACK'
  | 'ALREADY_USING_TOOL'
  | 'NOT_READY'

const COMPETITOR_REGEX = /\b(anota|ifood cardápio|instadelivery|saipos|goomer|yooga|já uso|ja uso|uso o)\b/i
const NOT_READY_REGEX = /\b(só pesquisando|so pesquisando|depois vejo|ainda não|ainda nao|não agora|nao agora)\b/i

export function detectSalesContextualIntent(input: {
  message: string
  lastAgentQuestion?: string
  profile?: SalesLeadProfile
}): SalesContextualIntent {
  const text = normalizeInboundText(input.message)
  const base = detectSalesAgentIntent(text)

  if (base === 'OPTOUT' || base === 'MEETING_REQUEST' || base === 'HUMAN_HANDOFF' || base === 'TRIAL_ACTIVATION') {
    return base
  }

  if (looksLikeLogisticsMisconception(text)) return 'CLARIFY_PRODUCT'
  if (looksLikeDeliveryPerKmQuestion(text)) return 'DELIVERY_PER_KM_QUESTION'

  const commercialTopic = detectCommercialQuestionTopic(text)
  if (commercialTopic && (base === 'OBJECTION_PRICE' || text.includes('?'))) {
    return base === 'OBJECTION_PRICE' ? 'OBJECTION_PRICE' : base
  }

  if (COMPETITOR_REGEX.test(text) && text.length > 12) return 'ALREADY_USING_TOOL'
  if (NOT_READY_REGEX.test(text)) return 'NOT_READY'

  const lastQ = input.lastAgentQuestion || ''
  if (looksLikeClarificationNotConsent(text)) return 'CLARIFY_PRODUCT'

  if (lastQ && /\b(3 perguntas|perguntas rápidas|responde sim)\b/i.test(lastQ)) {
    if (/^(sim|s|ok|pode|claro|bora|vamos)\b/i.test(text) && text.length < 24) return 'CONSENT_QUALIFICATION'
    if (looksLikeClarificationNotConsent(text)) return 'CLARIFY_PRODUCT'
  }

  if (lastQ && /\b(pedidos?|média|media|por dia)\b/i.test(lastQ)) {
    if (text.length >= 2) return 'QUAL_ANSWER_ORDERS'
  }
  if (lastQ && /\b(cidade|bairro)\b/i.test(lastQ)) {
    if (text.length >= 2 && !looksLikeLogisticsMisconception(text)) return 'QUAL_ANSWER_CITY'
  }
  if (lastQ && /\b(pesa|preocupa|pedidos|operac|pagamento)\b/i.test(lastQ)) {
    if (text.length >= 2) return 'QUAL_ANSWER_PAIN'
  }

  if (text.length > 45 && (looksLikePreLaunchOrNewBusiness(text) || !commercialTopic)) {
    return 'NARRATIVE_ANSWER'
  }

  if (/^(ok|blz|beleza|valeu|obrigad|show|perfeito|certo)[\s!.?]*$/i.test(text)) return 'SHORT_ACK'

  return base
}

export function isHighPriorityContextualIntent(intent: SalesContextualIntent): boolean {
  return (
    intent === 'OPTOUT' ||
    intent === 'MEETING_REQUEST' ||
    intent === 'HUMAN_HANDOFF' ||
    intent === 'TRIAL_ACTIVATION'
  )
}
