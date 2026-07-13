/**
 * Planner do agente comercial: decide próxima ação (LLM + fallback por regras).
 */
import { chatCompletion } from '@/lib/ai/openai'
import { detectCommercialQuestionTopic } from '@/lib/marketing/sales-commercial-knowledge'
import {
  detectSalesContextualIntent,
  isHighPriorityContextualIntent,
  type SalesContextualIntent,
} from '@/lib/marketing/sales-agent-contextual-intent'
import { formatHistoryForPrompt, type SalesConversationLog } from '@/lib/marketing/sales-conversation-history'
import {
  formatProfileForPrompt,
  profileQualificationGaps,
  type SalesLeadProfile,
} from '@/lib/marketing/sales-lead-profile'
import type { SalesLeadMemory } from '@/lib/marketing/sales-lead-memory'
import { retrieveSalesCommercialRagContext } from '@/lib/marketing/sales-commercial-rag'
import { type SalesAgentIntent } from '@/lib/marketing/sales-agent-policy'

const VALID_PLANNER_INTENTS: SalesAgentIntent[] = [
  'OPTOUT',
  'OBJECTION_PRICE',
  'OBJECTION_TIME',
  'MEETING_REQUEST',
  'HUMAN_HANDOFF',
  'TRIAL_ACTIVATION',
  'GREETING',
  'QUALIFICATION',
]

export type SalesPlannerAction =
  | 'greet_intro'
  | 'ask_qual_orders'
  | 'ask_qual_city'
  | 'ask_qual_pain'
  | 'answer_commercial'
  | 'clarify_logistics'
  | 'clarify_per_km'
  | 'offer_trial'
  | 'send_trial_link'
  | 'handoff_human'
  | 'opt_out'
  | 'meeting_request'
  | 'narrative_ack'
  | 'lifecycle_reply'
  | 'short_ack'
  | 'objection_time'

export type SalesAgentPlan = {
  action: SalesPlannerAction
  commercialTopic?: string | null
  intent: SalesAgentIntent
  markMeeting: boolean
  markHandoff: boolean
  echoLead?: string
  usedLlm: boolean
  handoffReason?: string
}

const VALID_ACTIONS = new Set<SalesPlannerAction>([
  'greet_intro',
  'ask_qual_orders',
  'ask_qual_city',
  'ask_qual_pain',
  'answer_commercial',
  'clarify_logistics',
  'clarify_per_km',
  'offer_trial',
  'send_trial_link',
  'handoff_human',
  'opt_out',
  'meeting_request',
  'narrative_ack',
  'lifecycle_reply',
  'short_ack',
  'objection_time',
])

function mapContextualToPlan(intent: SalesContextualIntent, topic: string | null): SalesAgentPlan {
  switch (intent) {
    case 'OPTOUT':
      return { action: 'opt_out', intent: 'OPTOUT', markMeeting: false, markHandoff: false, usedLlm: false }
    case 'MEETING_REQUEST':
      return {
        action: 'meeting_request',
        intent: 'MEETING_REQUEST',
        markMeeting: true,
        markHandoff: true,
        usedLlm: false,
      }
    case 'HUMAN_HANDOFF':
      return {
        action: 'handoff_human',
        intent: 'HUMAN_HANDOFF',
        markMeeting: false,
        markHandoff: true,
        handoffReason: 'pedido_humano',
        usedLlm: false,
      }
    case 'TRIAL_ACTIVATION':
      return {
        action: 'send_trial_link',
        intent: 'TRIAL_ACTIVATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'OBJECTION_TIME':
      return {
        action: 'objection_time',
        intent: 'OBJECTION_TIME',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'CLARIFY_PRODUCT':
      return {
        action: 'clarify_logistics',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'DELIVERY_PER_KM_QUESTION':
      return {
        action: 'clarify_per_km',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'CONSENT_QUALIFICATION':
      return {
        action: 'ask_qual_orders',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'QUAL_ANSWER_ORDERS':
      return {
        action: 'ask_qual_city',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'QUAL_ANSWER_CITY':
      return {
        action: 'ask_qual_pain',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'QUAL_ANSWER_PAIN':
      return {
        action: 'offer_trial',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'NARRATIVE_ANSWER':
      return {
        action: 'narrative_ack',
        intent: 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    case 'SHORT_ACK':
      return {
        action: 'short_ack',
        intent: 'GREETING',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    default:
      if (topic) {
        return {
          action: 'answer_commercial',
          commercialTopic: topic,
          intent: intent === 'OBJECTION_PRICE' ? 'OBJECTION_PRICE' : 'QUALIFICATION',
          markMeeting: false,
          markHandoff: false,
          usedLlm: false,
        }
      }
      return {
        action: 'greet_intro',
        intent: intent === 'GREETING' ? 'GREETING' : 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
  }
}

function planByRules(input: {
  contextualIntent: SalesContextualIntent
  profile: SalesLeadProfile
  memory: SalesLeadMemory | null | undefined
  inbound: string
}): SalesAgentPlan {
  const topic = detectCommercialQuestionTopic(input.inbound)

  if (isHighPriorityContextualIntent(input.contextualIntent)) {
    return mapContextualToPlan(input.contextualIntent, topic)
  }

  if (input.contextualIntent === 'CLARIFY_PRODUCT') {
    return mapContextualToPlan('CLARIFY_PRODUCT', null)
  }
  if (input.contextualIntent === 'DELIVERY_PER_KM_QUESTION') {
    return mapContextualToPlan('DELIVERY_PER_KM_QUESTION', null)
  }

  const lifecycle = input.memory?.lifecycle
  if (lifecycle === 'store_password_pending' || lifecycle === 'store_active' || lifecycle === 'store_legacy') {
    return {
      action: 'lifecycle_reply',
      intent: 'QUALIFICATION',
      markMeeting: false,
      markHandoff: false,
      usedLlm: false,
    }
  }

  if (topic && !['QUAL_ANSWER_ORDERS', 'QUAL_ANSWER_CITY', 'QUAL_ANSWER_PAIN'].includes(input.contextualIntent)) {
    const urgentTopics = new Set([
      'product_clarification_logistics',
      'delivery_per_km_fee',
      'price_after_trial',
      'price_general',
      'price_billing_cycles',
    ])
    const gaps = profileQualificationGaps(input.profile)
    const inDeepQual = gaps.needsPain && input.profile.city
    if (urgentTopics.has(topic) || !inDeepQual) {
      return {
        action: 'answer_commercial',
        commercialTopic: topic,
        intent: topic.startsWith('price') ? 'OBJECTION_PRICE' : 'QUALIFICATION',
        markMeeting: false,
        markHandoff: false,
        usedLlm: false,
      }
    }
  }

  if (input.contextualIntent === 'ALREADY_USING_TOOL') {
    return {
      action: 'answer_commercial',
      commercialTopic: 'comparison_competitor',
      intent: 'QUALIFICATION',
      markMeeting: false,
      markHandoff: false,
      usedLlm: false,
    }
  }

  if (input.contextualIntent === 'NARRATIVE_ANSWER') {
    const gaps = profileQualificationGaps(input.profile)
    if (gaps.needsCity) {
      return { action: 'narrative_ack', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false, echoLead: input.inbound.slice(0, 80) }
    }
    if (gaps.needsPain) {
      return { action: 'narrative_ack', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false, echoLead: input.inbound.slice(0, 80) }
    }
    return { action: 'offer_trial', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }

  const gaps = profileQualificationGaps(input.profile)
  if (input.contextualIntent === 'CONSENT_QUALIFICATION' || (input.contextualIntent === 'GREETING' && !input.profile.nameUsedInConversation)) {
    if (!input.profile.nameUsedInConversation) {
      return { action: 'greet_intro', intent: 'GREETING', markMeeting: false, markHandoff: false, usedLlm: false }
    }
    return { action: 'ask_qual_orders', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }

  if (input.contextualIntent === 'QUAL_ANSWER_ORDERS' || (gaps.needsCity && input.profile.ordersPerDay)) {
    return mapContextualToPlan('QUAL_ANSWER_ORDERS', null)
  }
  if (input.contextualIntent === 'QUAL_ANSWER_CITY' || (gaps.needsPain && input.profile.city)) {
    return mapContextualToPlan('QUAL_ANSWER_CITY', null)
  }
  if (input.contextualIntent === 'QUAL_ANSWER_PAIN' || (input.profile.mainPain && gaps.needsPain === false)) {
    return mapContextualToPlan('QUAL_ANSWER_PAIN', null)
  }

  if (gaps.needsOrders) {
    return { action: 'ask_qual_orders', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }
  if (gaps.needsCity) {
    return { action: 'ask_qual_city', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }
  if (gaps.needsPain) {
    return { action: 'ask_qual_pain', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }

  if (input.memory?.lifecycle === 'prospect_awaiting_trial_signup' || input.profile.mainPain) {
    return { action: 'offer_trial', intent: 'QUALIFICATION', markMeeting: false, markHandoff: false, usedLlm: false }
  }

  return mapContextualToPlan(input.contextualIntent, topic)
}

function shouldHandoffByHeuristics(input: {
  inbound: string
  profile: SalesLeadProfile
  contextualIntent: SalesContextualIntent
}): string | null {
  const t = input.inbound
  if (/\b(negociar|desconto especial|contrato|nota fiscal|boleto empresarial)\b/i.test(t)) {
    return 'negociacao_enterprise'
  }
  if (t.length > 280 && input.contextualIntent === 'NARRATIVE_ANSWER') {
    return 'mensagem_complexa'
  }
  if (/\b(puto|irritad|péssimo|pessimo|horrível|horrivel|não funciona|nao funciona)\b/i.test(t)) {
    return 'frustracao'
  }
  if (/\b(erp|totvs|sankhya|integraç[aã]o espec[ií]fica)\b/i.test(t)) {
    return 'integracao_especifica'
  }
  return null
}

export async function planSalesAgentTurn(input: {
  inbound: string
  leadName: string
  storeName: string
  profile: SalesLeadProfile
  history: SalesConversationLog
  memory: SalesLeadMemory | null | undefined
  llmEnabled: boolean
}): Promise<SalesAgentPlan> {
  const contextualIntent = detectSalesContextualIntent({
    message: input.inbound,
    lastAgentQuestion: input.profile.lastAgentQuestion,
    profile: input.profile,
  })

  const handoffReason = shouldHandoffByHeuristics({
    inbound: input.inbound,
    profile: input.profile,
    contextualIntent,
  })
  if (handoffReason) {
    return {
      action: 'handoff_human',
      intent: 'HUMAN_HANDOFF',
      markMeeting: false,
      markHandoff: true,
      handoffReason,
      usedLlm: false,
    }
  }

  if (!input.llmEnabled || !process.env.OPENAI_API_KEY) {
    return { ...planByRules({ contextualIntent, profile: input.profile, memory: input.memory, inbound: input.inbound }), usedLlm: false }
  }

  const rag = retrieveSalesCommercialRagContext(input.inbound, 4, input.profile.businessType)
  const profileBlock = formatProfileForPrompt(input.profile, input.storeName)
  const historyBlock = formatHistoryForPrompt(input.history, 8)

  try {
    const raw = await chatCompletion({
      messages: [
        {
          role: 'system',
          content: `Você planeja o próximo passo do agente comercial iDelivery (WhatsApp). Retorne só JSON.
Ações válidas: greet_intro, ask_qual_orders, ask_qual_city, ask_qual_pain, answer_commercial, clarify_logistics, clarify_per_km, offer_trial, send_trial_link, handoff_human, opt_out, meeting_request, narrative_ack, lifecycle_reply, short_ack, objection_time.
Regras: uma pergunta por vez; não repetir tópicos já em topicsExplained; se lead confundiu com motoboy → clarify_logistics; pergunta km → clarify_per_km; preço → answer_commercial com commercialTopic; pediu humano → handoff_human.

RAG:
${rag}`,
        },
        {
          role: 'user',
          content: `${historyBlock}\n\nPerfil:\n${profileBlock}\n\nMensagem lead: "${input.inbound}"\nIntent regras: ${contextualIntent}\nLifecycle: ${input.memory?.lifecycle || 'unknown'}

JSON: {"action":"...","commercialTopic":null,"intent":"QUALIFICATION","markMeeting":false,"markHandoff":false,"echoLead":""}`,
        },
      ],
      temperature: 0.2,
      maxTokens: 120,
      usageFeature: 'sales_commercial_planner',
    })
    const match = raw.match(/\{[\s\S]*\}/)
    const parsed = JSON.parse(match ? match[0] : raw)
    const action = VALID_ACTIONS.has(parsed.action) ? (parsed.action as SalesPlannerAction) : 'greet_intro'
    const intent = VALID_PLANNER_INTENTS.includes(parsed.intent)
      ? parsed.intent
      : 'QUALIFICATION'
    return {
      action,
      commercialTopic: parsed.commercialTopic || detectCommercialQuestionTopic(input.inbound),
      intent,
      markMeeting: Boolean(parsed.markMeeting),
      markHandoff: Boolean(parsed.markHandoff),
      echoLead: typeof parsed.echoLead === 'string' ? parsed.echoLead.slice(0, 80) : undefined,
      usedLlm: true,
    }
  } catch {
    return planByRules({ contextualIntent, profile: input.profile, memory: input.memory, inbound: input.inbound })
  }
}
