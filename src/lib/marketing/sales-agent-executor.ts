/**
 * Executor do agente comercial: transforma plano em mensagem WhatsApp.
 */
import { URLS } from '@/lib/constants/domains'
import {
  buildCommercialQuestionReply,
  buildPainStepClosingMessage,
  type CommercialQuestionTopic,
} from '@/lib/marketing/sales-commercial-knowledge'
import {
  leadFirstName,
  looksLikePreLaunchOrNewBusiness,
} from '@/lib/marketing/sales-agent-copy'
import type { SalesAgentPlan } from '@/lib/marketing/sales-agent-planner'
import type { SalesLeadProfile } from '@/lib/marketing/sales-lead-profile'
import { buildTrialLinkForPhone } from '@/lib/marketing/sales-lead-memory'
import type { SalesLeadMemory } from '@/lib/marketing/sales-lead-memory'
import {
  messageContainsGreeting,
  pickPortugueseGreetingForMessage,
  type SalesAgentIntent,
} from '@/lib/marketing/sales-agent-policy'
import type { SalesQualFlowState } from '@/lib/marketing/sales-agent-conversation'
import { chatCompletion } from '@/lib/ai/openai'
import { retrieveSalesCommercialRagContext } from '@/lib/marketing/sales-commercial-rag'
import { formatHistoryForPrompt, type SalesConversationLog } from '@/lib/marketing/sales-conversation-history'
import { formatProfileForPrompt } from '@/lib/marketing/sales-lead-profile'

export type SalesAgentTurnReply = {
  text: string
  nextStatus: 'REPLIED' | 'OPTOUT' | 'HUMAN_ASSIGNED'
  markMeeting: boolean
  markHandoff: boolean
  nextFlow: SalesQualFlowState | null
  intent: SalesAgentIntent
  markTrialLinkSent?: boolean
  lastAgentQuestion?: string
  topicExplained?: string
  markNameUsed?: boolean
  handoffSummary?: string
}

function buildGreetIntro(input: {
  name: string
  store: string
  inbound: string
  profile: SalesLeadProfile
}): string {
  const first = leadFirstName(input.name)
  const hasGreeting = messageContainsGreeting(input.inbound)
  const greetingBit = hasGreeting
    ? `${pickPortugueseGreetingForMessage(input.inbound)}, ${first}! `
    : `Oi, ${first}! `
  return (
    `${greetingBit}Sou da equipe iDelivery.\n\n` +
    `Para entender melhor a *${input.store}*, posso te fazer *3 perguntas rápidas*? Responde *sim* se puder.`
  )
}

function narrativeEcho(inbound: string, profile: SalesLeadProfile): string {
  const t = inbound.trim()
  if (t.length < 20) return ''
  if (profile.businessType === 'distribuidora/adega' && /\b(entrega|fim de semana|noite)\b/i.test(t)) {
    return 'Faz sentido — quando o cliente pede entrega no fim de semana/noite e vocês não atendem, é venda que fica na mesa.'
  }
  if (looksLikePreLaunchOrNewBusiness(t)) {
    return 'Legal, quem está começando já vale montar cardápio digital e pedidos online desde o início.'
  }
  const short = t.slice(0, 90).replace(/\s+/g, ' ')
  return short.length > 25 ? `Entendi — ${short}${t.length > 90 ? '…' : ''}` : ''
}

async function draftWithLlm(input: {
  inbound: string
  plan: SalesAgentPlan
  profile: SalesLeadProfile
  history: SalesConversationLog
  storeName: string
  draft: string
  llmEnabled: boolean
}): Promise<string> {
  if (!input.llmEnabled || !process.env.OPENAI_API_KEY || input.plan.action === 'send_trial_link') {
    return input.draft
  }
  const rag = retrieveSalesCommercialRagContext(input.inbound, 4, input.profile.businessType)
  try {
    const raw = await chatCompletion({
      messages: [
        {
          role: 'system',
          content:
            'Redija resposta WhatsApp comercial iDelivery: curta (máx 4 linhas), 1 pergunta, tom humano, sem listão de features. Não repita o nome do lead se nameUsed=true. Use só fatos do RAG.',
        },
        {
          role: 'user',
          content: `${formatHistoryForPrompt(input.history, 6)}\n\nPerfil:\n${formatProfileForPrompt(input.profile, input.storeName)}\nnameUsed=${input.profile.nameUsedInConversation}\n\nRAG:\n${rag}\n\nRascunho (mantenha fatos e CTA):\n${input.draft}`,
        },
      ],
      temperature: 0.35,
      maxTokens: 280,
      usageFeature: 'sales_commercial_executor',
    })
    const t = String(raw || '').trim()
    return t.length > 15 ? t : input.draft
  } catch {
    return input.draft
  }
}

export async function executeSalesAgentPlan(input: {
  plan: SalesAgentPlan
  inbound: string
  leadName: string
  storeName: string
  phone: string
  profile: SalesLeadProfile
  history: SalesConversationLog
  memory: SalesLeadMemory | null | undefined
  tenantId: string | null
  llmEnabled: boolean
}): Promise<SalesAgentTurnReply> {
  const name = leadFirstName(input.leadName)
  const store = input.storeName || 'sua loja'
  const link = buildTrialLinkForPhone(input.phone)

  const baseFlow = (): SalesQualFlowState => ({
    step: 'await_consent',
    answers: {
      ordersPerDay: input.profile.ordersPerDay,
      city: input.profile.city,
      mainPain: input.profile.mainPain,
    },
    nameUsed: input.profile.nameUsedInConversation,
  })

  switch (input.plan.action) {
    case 'opt_out':
      return {
        text: `Combinado. Pauso as mensagens por aqui.\n\nSe quiser retomar, escreva *quero testar*.`,
        nextStatus: 'OPTOUT',
        markMeeting: false,
        markHandoff: false,
        nextFlow: null,
        intent: 'OPTOUT',
      }

    case 'meeting_request':
      return {
        text:
          `Perfeito! Um consultor agenda a demo da *${store}*.\n\n` +
          `Me manda o melhor horário (hoje ou amanhã) e sua cidade.`,
        nextStatus: 'HUMAN_ASSIGNED',
        markMeeting: true,
        markHandoff: true,
        nextFlow: {
          step: 'done',
          answers: {
            ordersPerDay: input.profile.ordersPerDay,
            city: input.profile.city,
            mainPain: input.profile.mainPain,
          },
          nameUsed: true,
        },
        intent: 'MEETING_REQUEST',
        handoffSummary: `Lead pediu reunião/demo. Loja: ${store}.`,
      }

    case 'handoff_human': {
      const hint = input.profile.businessType ? ` (${input.profile.businessType})` : ''
      const city = input.profile.city ? ` em ${input.profile.city}` : ''
      return {
        text:
          `Vou te passar para um consultor da iDelivery${hint}${city} — ele continua daqui em instantes.\n\n` +
          `Enquanto isso, posso adiantar *preço* ou o *teste de 7 dias grátis*.`,
        nextStatus: 'HUMAN_ASSIGNED',
        markMeeting: false,
        markHandoff: true,
        nextFlow: { step: 'done', answers: {}, nameUsed: true },
        intent: 'HUMAN_HANDOFF',
        handoffSummary:
          input.plan.handoffReason ||
          `Handoff: ${input.inbound.slice(0, 200)}. Perfil: ${formatProfileForPrompt(input.profile, store)}`,
      }
    }

    case 'objection_time':
      return {
        text: `Sem pressa. Quando quiser retomar, é só mandar *oi* por aqui.`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { step: 'done', answers: {}, nameUsed: true },
        intent: 'OBJECTION_TIME',
      }

    case 'lifecycle_reply': {
      const login = `${URLS.APP}/login`
      if (input.memory?.lifecycle === 'store_password_pending') {
        return {
          text:
            `Sua loja *${store}* já foi criada. ✅\n\n` +
            `Falta definir a *senha* pelo e-mail (confira spam). Depois: *${login}*`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { step: 'done', answers: {} },
          intent: 'QUALIFICATION',
        }
      }
      return {
        text: `Sua loja *${store}* já está na iDelivery.\n\nAcesse: *${login}*`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { step: 'done', answers: {} },
        intent: 'QUALIFICATION',
      }
    }

    case 'send_trial_link':
      return {
        text: `Link do cadastro (*7 dias grátis*):\n\n👉 ${link}`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { step: 'done', answers: {}, nameUsed: true },
        intent: 'TRIAL_ACTIVATION',
        markTrialLinkSent: true,
        lastAgentQuestion: undefined,
      }

    case 'greet_intro': {
      const text = buildGreetIntro({
        name: input.leadName,
        store,
        inbound: input.inbound,
        profile: input.profile,
      })
      return {
        text,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...baseFlow(), step: 'await_consent', nameUsed: true },
        intent: 'GREETING',
        markNameUsed: true,
        lastAgentQuestion: 'Posso te fazer 3 perguntas rápidas? Responde sim se puder.',
      }
    }

    case 'ask_qual_orders':
      return {
        text: `Quantos pedidos por dia sua loja costuma ter, em média? (um número aproximado já ajuda)`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...baseFlow(), step: 'q_orders', nameUsed: true },
        intent: 'QUALIFICATION',
        lastAgentQuestion: 'Quantos pedidos por dia em média?',
      }

    case 'ask_qual_city': {
      const pre = input.profile.businessStage === 'pre_launch'
      return {
        text: pre
          ? `Em qual cidade ou bairro vocês pretendem atender?`
          : `Em qual cidade ou bairro vocês atendem mais?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...baseFlow(), step: 'q_city', nameUsed: true },
        intent: 'QUALIFICATION',
        lastAgentQuestion: 'Qual cidade ou bairro?',
      }
    }

    case 'ask_qual_pain': {
      const pre = input.profile.businessStage === 'pre_launch'
      return {
        text: pre
          ? `O que mais te preocupa ao abrir: *pedidos*, *operação* (cozinha/balcão) ou *pagamento*?`
          : `O que mais pesa hoje: *pedidos*, *operação* (cozinha/balcão) ou *pagamento*?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...baseFlow(), step: 'q_pain', nameUsed: true },
        intent: 'QUALIFICATION',
        lastAgentQuestion: 'O que mais pesa: pedidos, operação ou pagamento?',
      }
    }

    case 'clarify_logistics': {
      let text = await buildCommercialQuestionReply({
        topic: 'product_clarification_logistics',
        leadName: input.leadName,
        storeName: store,
        includeTrialNudge: false,
      })
      if (!input.profile.topicsExplained?.includes('logistics')) {
        text = await draftWithLlm({ ...input, draft: text, plan: input.plan })
      }
      return {
        text,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: 'QUALIFICATION',
        topicExplained: 'logistics',
        lastAgentQuestion: 'Quer que eu explique o teste grátis de 7 dias?',
      }
    }

    case 'clarify_per_km': {
      const text = await buildCommercialQuestionReply({
        topic: 'delivery_per_km_fee',
        leadName: input.leadName,
        storeName: store,
        includeTrialNudge: false,
      })
      return {
        text,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: 'QUALIFICATION',
        topicExplained: 'per_km',
        lastAgentQuestion: 'Quer os valores do plano ou o link do teste?',
      }
    }

    case 'answer_commercial': {
      const topic = (input.plan.commercialTopic ||
        'price_general') as CommercialQuestionTopic
      const skipNudge = Boolean(input.profile.mainPain)
      let text = await buildCommercialQuestionReply({
        topic,
        leadName: input.leadName,
        storeName: store,
        mainPain: input.profile.mainPain,
        includeTrialNudge: !skipNudge && input.memory?.lifecycle !== 'prospect_awaiting_trial_signup',
      })
      if (input.profile.topicsExplained?.includes(topic)) {
        text = text.split('\n\n')[0] || text
      }
      text = await draftWithLlm({ ...input, draft: text, plan: input.plan })
      return {
        text,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: input.plan.intent,
        topicExplained: topic,
        lastAgentQuestion: 'Quer o link do teste grátis?',
      }
    }

    case 'offer_trial': {
      const text = buildPainStepClosingMessage({
        leadName: input.leadName,
        mainPain: input.profile.mainPain || 'sua operação',
      })
      return {
        text,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...baseFlow(), step: 'await_trial' },
        intent: 'QUALIFICATION',
        lastAgentQuestion: 'Quer começar o teste agora? Responde sim.',
        topicExplained: 'trial_offer',
      }
    }

    case 'narrative_ack': {
      const echo = narrativeEcho(input.inbound, input.profile) || input.plan.echoLead
      const gaps = {
        needsCity: !input.profile.city,
        needsPain: !input.profile.mainPain,
        needsOrders: !input.profile.ordersPerDay && input.profile.businessStage !== 'pre_launch',
      }
      let follow = ''
      let lastQ = ''
      if (gaps.needsOrders) {
        follow = `\n\nQuantos pedidos por dia vocês costumam ter (ou esperam), em média?`
        lastQ = 'Quantos pedidos por dia em média?'
      } else if (gaps.needsCity) {
        follow = `\n\nEm qual cidade ou bairro vocês atendem (ou vão atender)?`
        lastQ = 'Qual cidade ou bairro?'
      } else if (gaps.needsPain) {
        follow = `\n\nO que mais pesa: *pedidos*, *operação* ou *pagamento*?`
        lastQ = 'O que mais pesa: pedidos, operação ou pagamento?'
      } else {
        follow = `\n\nQuer que eu explique o *teste de 7 dias grátis*?`
        lastQ = 'Quer o teste de 7 dias grátis?'
      }
      const text = [echo, follow].filter(Boolean).join('')
      return {
        text: text || follow,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: 'QUALIFICATION',
        lastAgentQuestion: lastQ,
      }
    }

    case 'short_ack':
      return {
        text: `Posso tirar dúvidas sobre *preço*, *recursos* ou mandar o *teste grátis*. O que prefere?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: 'GREETING',
        lastAgentQuestion: 'O que prefere: preço, recursos ou teste grátis?',
      }

    default:
      return {
        text: buildGreetIntro({ name: input.leadName, store, inbound: input.inbound, profile: input.profile }),
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: baseFlow(),
        intent: 'GREETING',
        markNameUsed: true,
        lastAgentQuestion: 'Posso te fazer 3 perguntas rápidas?',
      }
  }
}
