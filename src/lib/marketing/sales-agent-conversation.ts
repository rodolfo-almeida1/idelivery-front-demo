import { URLS } from '@/lib/constants/domains'
import {
  buildCommercialQuestionReply,
  buildPainStepClosingMessage,
  detectCommercialQuestionTopic,
  looksLikeCommercialQuestion,
} from '@/lib/marketing/sales-commercial-knowledge'
import {
  detectSalesAgentIntent,
  messageContainsGreeting,
  messageLooksLikeDirectQuestion,
  normalizeInboundText,
  pickPortugueseGreetingForMessage,
  type SalesAgentIntent,
} from '@/lib/marketing/sales-agent-policy'
import { splitSalesContactInternalNotes, mergeSalesContactInternalNotes } from '@/lib/marketing/sales-contact-internal-notes'
import {
  buildLoginUrl,
  buildTrialLinkForPhone,
  type SalesLeadMemory,
} from '@/lib/marketing/sales-lead-memory'
import {
  leadFirstName,
  looksLikeClarificationNotConsent,
  looksLikePreLaunchOrNewBusiness,
} from '@/lib/marketing/sales-agent-copy'

export type SalesQualFlowStep =
  | 'await_consent'
  | 'q_orders'
  | 'q_city'
  | 'q_pain'
  | 'await_trial'
  | 'done'

export type SalesQualAnswers = {
  ordersPerDay?: string
  city?: string
  mainPain?: string
}

export type SalesQualFlowState = {
  step: SalesQualFlowStep
  answers: SalesQualAnswers
  startedAt?: string
  /** Após a 1ª saudação com o nome do lead, não repetir o nome nas mensagens seguintes. */
  nameUsed?: boolean
}

export type SalesConversationReply = {
  text: string
  nextStatus: 'REPLIED' | 'OPTOUT' | 'HUMAN_ASSIGNED'
  markMeeting: boolean
  markHandoff: boolean
  nextFlow: SalesQualFlowState | null
  intent: SalesAgentIntent
  /** Persiste `trialLinkSentAt` nas notas do lead/prospecto. */
  markTrialLinkSent?: boolean
  /** Resposta já adequada — não passar pelo LLM (evita textão e nome em toda frase). */
  skipLlmEnhance?: boolean
}

const POSITIVE_REPLY_REGEX =
  /^(sim|s|ss|ok|okay|pode|claro|bora|vamos|manda|isso|certo|fechado|beleza|blz|pode ser|com certeza|afirmativo|yes|yea)\b/i

/** "Quero testar" é sim; "Quero saber quanto custa" é pergunta — não é aceite do trial. */
const TRIAL_YES_REGEX =
  /\b(quero testar|quero começar|quero comecar|quero o teste|quero cadastrar|pode mandar o link|manda o link|bora testar|vamos testar)\b/i
const NEGATIVE_REPLY_REGEX =
  /^(não|nao|n|depois|agora não|agora nao|negativo)\b|(?:\b)(sem interesse|não quero|nao quero|agora não|agora nao)(?:\b)/i

function firstName(raw: string) {
  return leadFirstName(raw)
}

function withNameUsed(flow: SalesQualFlowState | null): SalesQualFlowState | null {
  if (!flow) return null
  return { ...flow, nameUsed: true }
}

function buildTrialLink(phone: string): string {
  return buildTrialLinkForPhone(phone)
}

function shouldSkipQualificationRestart(memory: SalesLeadMemory | null | undefined): boolean {
  if (!memory) return false
  return (
    memory.lifecycle === 'store_password_pending' ||
    memory.lifecycle === 'store_active' ||
    memory.lifecycle === 'store_legacy'
  )
}

function buildStorePasswordPendingReply(input: {
  name: string
  store: string
  intent: SalesAgentIntent
}): SalesConversationReply {
  const login = buildLoginUrl()
  return {
    text:
      `Sua loja *${input.store}* já foi criada na iDelivery. ✅\n\n` +
      `Falta só *definir a senha* pelo link que enviamos no seu e-mail (confira também spam/lixo eletrônico).\n\n` +
      `Depois acesse: *${login}*\n\n` +
      `Se não achou o e-mail, me avisa que priorizamos seu caso.`,
    nextStatus: 'REPLIED',
    markMeeting: false,
    markHandoff: false,
    nextFlow: { step: 'done', answers: {} },
    intent: input.intent,
  }
}

function buildStoreActiveReturnReply(input: {
  name: string
  store: string
  intent: SalesAgentIntent
}): SalesConversationReply {
  const login = buildLoginUrl()
  return {
    text:
      `Oi, ${input.name}! Sua *${input.store}* já está na iDelivery. 💚\n\n` +
      `Painel: *${login}*\n\n` +
      `Posso tirar dúvidas sobre *preço*, *WhatsApp com IA*, *Pix/cartão*, *cupons* ou *status do pedido*. O que você precisa?`,
    nextStatus: 'REPLIED',
    markMeeting: false,
    markHandoff: false,
    nextFlow: { step: 'done', answers: {} },
    intent: input.intent,
  }
}

function buildProspectTrialNudgeReply(input: {
  name: string
  phone: string
  intent: SalesAgentIntent
  flow: SalesQualFlowState | null
}): SalesConversationReply {
  const link = buildTrialLink(input.phone)
  return {
    text:
      `Oi, ${input.name}! Vi que você já pediu o cadastro do teste grátis.\n\n` +
      `Conseguiu abrir o link? Leva poucos minutos:\n\n` +
      `👉 ${link}\n\n` +
      `Se travou em algum passo, me conta qual tela que te ajudo.`,
    nextStatus: 'REPLIED',
    markMeeting: false,
    markHandoff: false,
    nextFlow: input.flow ? { ...input.flow, step: 'await_trial' } : { step: 'await_trial', answers: {} },
    intent: input.intent,
  }
}

function tryLifecycleAwareReply(input: {
  memory: SalesLeadMemory | null | undefined
  text: string
  intent: SalesAgentIntent
  name: string
  store: string
  phone: string
  flow: SalesQualFlowState | null
}): SalesConversationReply | null {
  const memory = input.memory
  if (!memory) return null

  if (memory.lifecycle === 'store_password_pending') {
    if (
      input.intent === 'GREETING' ||
      input.intent === 'TRIAL_ACTIVATION' ||
      messageContainsGreeting(input.text) ||
      SHORT_ACK_LIFECYCLE_REGEX.test(input.text)
    ) {
      return buildStorePasswordPendingReply({
        name: input.name,
        store: input.store,
        intent: input.intent,
      })
    }
    if (looksLikeCommercialQuestion(input.text) || detectCommercialQuestionTopic(input.text)) {
      return null
    }
    if (input.intent === 'HUMAN_HANDOFF' || input.intent === 'MEETING_REQUEST') return null
    return buildStorePasswordPendingReply({
      name: input.name,
      store: input.store,
      intent: input.intent,
    })
  }

  if (memory.lifecycle === 'store_active' || memory.lifecycle === 'store_legacy') {
    if (
      input.intent === 'TRIAL_ACTIVATION' ||
      (input.intent === 'GREETING' && !looksLikeCommercialQuestion(input.text))
    ) {
      return {
        text:
          `Sua loja *${input.store}* já está ativa.\n\n` +
          `Acesse o painel: *${buildLoginUrl()}* com o e-mail do cadastro.`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { step: 'done', answers: input.flow?.answers ?? {} },
        intent: input.intent,
      }
    }
    if (
      input.intent === 'GREETING' ||
      messageContainsGreeting(input.text) ||
      SHORT_ACK_LIFECYCLE_REGEX.test(input.text)
    ) {
      return buildStoreActiveReturnReply({
        name: input.name,
        store: input.store,
        intent: input.intent,
      })
    }
  }

  if (memory.lifecycle === 'prospect_awaiting_trial_signup') {
    if (
      input.intent === 'GREETING' ||
      input.intent === 'TRIAL_ACTIVATION' ||
      messageContainsGreeting(input.text) ||
      /travou|não consegui|nao consegui|link|cadastro|ativar/i.test(input.text)
    ) {
      return buildProspectTrialNudgeReply({
        name: input.name,
        phone: input.phone,
        intent: input.intent,
        flow: input.flow,
      })
    }
  }

  return null
}

const SHORT_ACK_LIFECYCLE_REGEX =
  /^(\d{1,2}|sim|não|nao|ok|blz|beleza|valeu|obrigad[oa]|show|perfeito|isso|ta|tá|certo|fechado|pode ser)[\s!.?]*$/i

export function readSalesQualFlowState(internalNotes: string | null | undefined): SalesQualFlowState | null {
  const { structured } = splitSalesContactInternalNotes(internalNotes)
  const raw = structured.salesQualFlow
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const step = o.step
  if (
    step !== 'await_consent' &&
    step !== 'q_orders' &&
    step !== 'q_city' &&
    step !== 'q_pain' &&
    step !== 'await_trial' &&
    step !== 'done'
  ) {
    return null
  }
  const answers =
    o.answers && typeof o.answers === 'object' && !Array.isArray(o.answers)
      ? (o.answers as SalesQualAnswers)
      : {}
  return {
    step,
    answers,
    startedAt: typeof o.startedAt === 'string' ? o.startedAt : undefined,
    nameUsed: o.nameUsed === true,
  }
}

const QUAL_COMMERCIAL_INTERRUPT_TOPICS = new Set([
  'product_clarification_logistics',
  'delivery_per_km_fee',
  'price_after_trial',
  'price_general',
  'price_billing_cycles',
])

function shouldAnswerCommercialBeforeQualStep(
  step: SalesQualFlowStep,
  topic: NonNullable<ReturnType<typeof detectCommercialQuestionTopic>>
): boolean {
  if (step === 'await_consent' || step === 'await_trial' || step === 'done') return true
  return QUAL_COMMERCIAL_INTERRUPT_TOPICS.has(topic)
}

export function writeSalesQualFlowToNotes(
  internalNotes: string | null | undefined,
  flow: SalesQualFlowState | null
): string | null {
  const { structured, freeformTail } = splitSalesContactInternalNotes(internalNotes)
  const next = { ...structured }
  if (flow) {
    next.salesQualFlow = flow
  } else {
    delete next.salesQualFlow
  }
  return mergeSalesContactInternalNotes(next, freeformTail)
}

export function isSalesQualificationFlowActive(flow: SalesQualFlowState | null): boolean {
  if (!flow) return false
  return flow.step !== 'done' && flow.step !== 'await_consent'
}

function isAffirmative(text: string, intent: SalesAgentIntent): boolean {
  const t = normalizeInboundText(text)
  if (!t) return false
  if (NEGATIVE_REPLY_REGEX.test(t)) return false
  if (looksLikeClarificationNotConsent(t)) return false
  if (looksLikeCommercialQuestion(t) || detectCommercialQuestionTopic(t)) return false
  if (intent === 'TRIAL_ACTIVATION' && TRIAL_YES_REGEX.test(t)) return true
  if (intent === 'TRIAL_ACTIVATION') return false
  if (TRIAL_YES_REGEX.test(t)) return true
  if (POSITIVE_REPLY_REGEX.test(t)) return true
  if (/^(pode ser|tudo bem|manda ver|fechou|show|perfeito)$/i.test(t)) return true
  return false
}

function isNegative(text: string): boolean {
  const t = normalizeInboundText(text)
  return Boolean(t && NEGATIVE_REPLY_REGEX.test(t))
}

function isLikelyOrdersCount(text: string): boolean {
  const t = normalizeInboundText(text)
  if (!t) return false
  if (/^\d{1,4}$/.test(t)) return true
  if (/\b\d{1,4}\b/.test(t) && /\b(pedido|pedidos|dia|média|media|por dia)\b/i.test(t)) return true
  return false
}

function buildAwaitConsentOpener(input: {
  name: string
  store: string
  inbound: string
  intent: SalesAgentIntent
}): string {
  const hasGreeting = messageContainsGreeting(input.inbound) || input.intent === 'GREETING'
  const hasQuestion =
    messageLooksLikeDirectQuestion(input.inbound) ||
    (input.intent === 'QUALIFICATION' && input.inbound.length > 12)

  const greetingBit = hasGreeting
    ? `${pickPortugueseGreetingForMessage(input.inbound)}, ${input.name}! `
    : `Oi, ${input.name}! `

  let text = `${greetingBit} Sou da equipe iDelivery.`
  if (hasQuestion) {
    text += `\n\nUm consultor já vê sua mensagem e te responde por aqui em instantes.`
  }
  text += `\n\nPara entender melhor a *${input.store}*, posso te fazer *3 perguntas rápidas*? Responde *sim* se puder.`
  return text
}

function buildHumanEscalationReply(name: string, store: string): SalesConversationReply {
  return {
    text:
      `Certo, ${name}! Um consultor da iDelivery continua com você sobre a *${store}* em instantes.\n\n` +
      `Se preferir retomar o cadastro do teste depois, é só escrever *quero testar*.`,
    nextStatus: 'HUMAN_ASSIGNED',
    markMeeting: false,
    markHandoff: true,
    nextFlow: { step: 'done', answers: {} },
    intent: 'HUMAN_HANDOFF',
  }
}

async function buildPricingAndTrialOffer(name: string, mainPain?: string): Promise<string> {
  if (mainPain?.trim()) {
    return buildPainStepClosingMessage({ leadName: name, mainPain: mainPain.trim() })
  }
  const overview = await buildCommercialQuestionReply({
    topic: 'price_after_trial',
    leadName: name,
    includeTrialNudge: false,
  })
  return `${overview}\n\nQuer começar o teste agora? Responda *sim* que te mando o cadastro.`
}

async function tryCommercialQuestionReply(input: {
  text: string
  name: string
  store: string
  flow: SalesQualFlowState
  includeTrialNudge: boolean
}): Promise<SalesConversationReply | null> {
  const topic = detectCommercialQuestionTopic(input.text)
  if (!topic) return null

  const answer = await buildCommercialQuestionReply({
    topic,
    leadName: input.name,
    storeName: input.store,
    mainPain: input.flow.answers?.mainPain,
    includeTrialNudge: input.includeTrialNudge,
  })

  return {
    text: answer,
    nextStatus: 'REPLIED',
    markMeeting: false,
    markHandoff: false,
    nextFlow: input.flow,
    intent: 'QUALIFICATION',
    skipLlmEnhance: true,
  }
}

function buildSpecialIntentReply(input: {
  intent: SalesAgentIntent
  leadName: string
  storeName: string
  phone: string
  tenantId: string | null
  flow: SalesQualFlowState | null
}): SalesConversationReply | null {
  const name = firstName(input.leadName)
  const store = input.storeName || 'sua loja'

  switch (input.intent) {
    case 'OPTOUT':
      return {
        text: `Combinado, ${name}. Pauso as mensagens por aqui.\n\nSe quiser retomar, escreva *quero testar*.`,
        nextStatus: 'OPTOUT',
        markMeeting: false,
        markHandoff: false,
        nextFlow: null,
        intent: input.intent,
      }
    case 'MEETING_REQUEST':
      return {
        text:
          `Perfeito, ${name}! Um consultor agenda com você a demo da *${store}*.\n\n` +
          `Me manda o melhor horário (hoje ou amanhã) e sua cidade.`,
        nextStatus: 'HUMAN_ASSIGNED',
        markMeeting: true,
        markHandoff: true,
        nextFlow: input.flow ? { ...input.flow, step: 'done' } : null,
        intent: input.intent,
      }
    case 'HUMAN_HANDOFF':
      return {
        text:
          `Certo, ${name}! Um consultor da iDelivery te atende por aqui em instantes sobre a *${store}*.`,
        nextStatus: 'HUMAN_ASSIGNED',
        markMeeting: false,
        markHandoff: true,
        nextFlow: input.flow ? { ...input.flow, step: 'done' } : null,
        intent: input.intent,
      }
    case 'TRIAL_ACTIVATION':
      if (input.tenantId) {
        return {
          text:
            `Sua loja *${store}* já está na iDelivery.\n\n` +
            `Acesse: *${URLS.APP}/login* com o e-mail do cadastro.`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { step: 'done', answers: input.flow?.answers ?? {} },
          intent: input.intent,
        }
      }
      if (input.flow?.step === 'await_trial' || input.flow?.step === 'done') {
        const link = buildTrialLink(input.phone)
        return {
          text:
            `Ótimo, ${name}! 🚀\n\n` +
            `Cadastro dos *7 dias grátis* (leva poucos minutos):\n\n` +
            `👉 ${link}`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { step: 'done', answers: input.flow?.answers ?? {} },
          intent: input.intent,
          markTrialLinkSent: true,
        }
      }
      return null
    default:
      return null
  }
}

export async function advanceSalesConversation(input: {
  inboundMessage: string
  leadName: string
  storeName: string
  phone: string
  tenantId: string | null
  internalNotes: string | null
  leadMemory?: SalesLeadMemory | null
}): Promise<SalesConversationReply> {
  const text = normalizeInboundText(input.inboundMessage)
  const intent = detectSalesAgentIntent(text)
  const name = firstName(input.leadName)
  const store = input.storeName || 'sua loja'
  let flow = readSalesQualFlowState(input.internalNotes)

  const lifecycleReply = tryLifecycleAwareReply({
    memory: input.leadMemory,
    text,
    intent,
    name,
    store,
    phone: input.phone,
    flow,
  })
  if (lifecycleReply) return lifecycleReply

  const special = buildSpecialIntentReply({
    intent,
    leadName: input.leadName,
    storeName: input.storeName,
    phone: input.phone,
    tenantId: input.tenantId,
    flow,
  })
  if (special) return special

  if (!flow && !shouldSkipQualificationRestart(input.leadMemory)) {
    flow = {
      step: 'await_consent',
      answers: {},
      startedAt: new Date().toISOString(),
    }
  } else if (!flow && shouldSkipQualificationRestart(input.leadMemory)) {
    flow = { step: 'done', answers: {} }
  }
  if (!flow) {
    flow = { step: 'await_consent', answers: {}, startedAt: new Date().toISOString() }
  }

  const earlyTopic = detectCommercialQuestionTopic(text)
  if (earlyTopic && shouldAnswerCommercialBeforeQualStep(flow.step, earlyTopic)) {
    const commercialEarly = await tryCommercialQuestionReply({
      text,
      name,
      store,
      flow,
      includeTrialNudge: flow.step === 'await_trial' || flow.step === 'done',
    })
    if (commercialEarly) return commercialEarly
  }

  if (intent === 'OBJECTION_PRICE' && flow.step === 'await_consent') {
    const priceReply = await buildCommercialQuestionReply({
      topic: 'price_general',
      leadName: name,
      storeName: store,
      includeTrialNudge: false,
    })
    return {
      text:
        `${priceReply}\n\n` +
        `Antes de fechar, posso te fazer *3 perguntas rápidas* sobre a *${store}*? Responde *sim* se puder.`,
      nextStatus: 'REPLIED',
      markMeeting: false,
      markHandoff: false,
      nextFlow: flow,
      intent,
      skipLlmEnhance: true,
    }
  }

  if (intent === 'OBJECTION_TIME') {
    return {
      text: `Sem pressa, ${name}. Quando quiser retomar, é só mandar *oi* por aqui.`,
      nextStatus: 'REPLIED',
      markMeeting: false,
      markHandoff: false,
      nextFlow: { ...flow, step: 'done' },
      intent,
    }
  }

  switch (flow.step) {
    case 'await_consent': {
      if (shouldSkipQualificationRestart(input.leadMemory)) {
        return buildStoreActiveReturnReply({ name, store, intent })
      }
      if (isNegative(text)) {
        return {
          text: `Tudo bem, ${name}! Se mudar de ideia, escreva *quero testar* ou *oi*.`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { ...flow, step: 'done' },
          intent,
        }
      }
      if (isAffirmative(text, intent)) {
        return {
          text: `Ótimo! Quantos pedidos por dia sua loja costuma ter, em média? (um número aproximado já ajuda)`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: withNameUsed({ ...flow, step: 'q_orders' })!,
          intent,
          skipLlmEnhance: true,
        }
      }
      return {
        text: buildAwaitConsentOpener({ name, store, inbound: text, intent }),
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: withNameUsed(flow),
        intent,
        skipLlmEnhance: true,
      }
    }

    case 'q_orders': {
      if (looksLikePreLaunchOrNewBusiness(text)) {
        return {
          text:
            `Legal! Para quem está começando, o ideal é já sair com cardápio digital e pedidos online.\n\n` +
            `Em qual cidade ou bairro vocês pretendem atender?`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: {
            ...flow,
            step: 'q_city',
            answers: { ...flow.answers, ordersPerDay: 'pré-abertura' },
          },
          intent,
          skipLlmEnhance: true,
        }
      }
      if (!isLikelyOrdersCount(text) && looksLikeCommercialQuestion(text)) {
        const commercial = await tryCommercialQuestionReply({
          text,
          name,
          store,
          flow,
          includeTrialNudge: false,
        })
        if (commercial) {
          return {
            ...commercial,
            text: `${commercial.text}\n\n_(Quando quiser, me manda só um número aproximado de pedidos por dia.)_`,
          }
        }
      }
      if (
        !isLikelyOrdersCount(text) &&
        (messageContainsGreeting(text) ||
          (messageLooksLikeDirectQuestion(text) && !looksLikeCommercialQuestion(text)) ||
          (text.length > 20 && !/\d/.test(text)))
      ) {
        return buildHumanEscalationReply(name, store)
      }
      if (text.length < 1) {
        return {
          text: `Pode me mandar um número aproximado de pedidos por dia?`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: flow,
          intent,
        }
      }
      return {
        text: `Anotado. Em qual cidade ou bairro vocês atendem mais?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: {
          ...flow,
          step: 'q_city',
          answers: { ...flow.answers, ordersPerDay: text.slice(0, 120) },
        },
        intent,
      }
    }

    case 'q_city': {
      if (looksLikeCommercialQuestion(text)) {
        const commercial = await tryCommercialQuestionReply({
          text,
          name,
          store,
          flow,
          includeTrialNudge: false,
        })
        if (commercial) {
          return {
            ...commercial,
            text: `${commercial.text}\n\n_(E qual cidade ou bairro vocês atendem mais?)_`,
          }
        }
      }
      if (messageLooksLikeDirectQuestion(text)) {
        return buildHumanEscalationReply(name, store)
      }
      if (text.length < 2) {
        return {
          text: `Qual cidade ou bairro principal da entrega?`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: flow,
          intent,
        }
      }
      const cityNote = text.slice(0, 120)
      const preLaunch = /pré-abertura|pre-abertura/i.test(flow.answers?.ordersPerDay || '')
      return {
        text: preLaunch
          ? `Beleza, anotei *${cityNote}*.\n\nO que mais te preocupa ao abrir: *pedidos*, *operação* (cozinha/balcão) ou *pagamento*?`
          : `Anotado. O que mais pesa hoje: *pedidos*, *operação* (cozinha/balcão) ou *pagamento*?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: {
          ...flow,
          step: 'q_pain',
          answers: { ...flow.answers, city: cityNote },
        },
        intent,
        skipLlmEnhance: true,
      }
    }

    case 'q_pain': {
      if (looksLikeCommercialQuestion(text)) {
        const commercial = await tryCommercialQuestionReply({
          text,
          name,
          store,
          flow,
          includeTrialNudge: true,
        })
        if (commercial) return commercial
      }
      if (
        messageLooksLikeDirectQuestion(text) &&
        !/\b(pedido|operac|pagamento|cozinha|balcão|balcao|entrega)\b/i.test(text)
      ) {
        return buildHumanEscalationReply(name, store)
      }
      const answers = {
        ...flow.answers,
        mainPain: text.slice(0, 160) || 'não informado',
      }
      const pricingText = buildPainStepClosingMessage({ leadName: name, mainPain: answers.mainPain })
      return {
        text: pricingText,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: { ...flow, step: 'await_trial', answers },
        intent,
        skipLlmEnhance: true,
      }
    }

    case 'await_trial': {
      const commercial = await tryCommercialQuestionReply({
        text,
        name,
        store,
        flow,
        includeTrialNudge: true,
      })
      if (commercial) return commercial

      if (isNegative(text)) {
        return {
          text: `Sem problema, ${name}. Quando quiser, é só escrever *quero testar* que te mando o link.`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { ...flow, step: 'done' },
          intent,
        }
      }
      if (isAffirmative(text, intent) || intent === 'TRIAL_ACTIVATION') {
        const link = buildTrialLink(input.phone)
        return {
          text:
            `Perfeito, ${name}! 🚀\n\n` +
            `Link do cadastro (*7 dias grátis*):\n\n` +
            `👉 ${link}`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { ...flow, step: 'done' },
          intent,
          markTrialLinkSent: true,
        }
      }
      if (intent === 'OBJECTION_PRICE') {
        const pricingText = await buildPricingAndTrialOffer(name, flow.answers?.mainPain)
        return {
          text: pricingText,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: flow,
          intent,
        }
      }
      return {
        text: `Posso tirar dúvidas sobre *preço*, *recursos* ou *WhatsApp com IA*. Quer o link do teste grátis? Responde *sim* ou *quero testar*.`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: flow,
        intent,
      }
    }

    case 'done':
    default: {
      const commercialDone = await tryCommercialQuestionReply({
        text,
        name,
        store,
        flow,
        includeTrialNudge: true,
      })
      if (commercialDone) return commercialDone

      if (intent === 'OBJECTION_PRICE') {
        const pricingText = await buildPricingAndTrialOffer(name, flow.answers?.mainPain)
        return {
          text: pricingText,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { step: 'await_trial', answers: flow.answers },
          intent,
        }
      }
      if (intent === 'TRIAL_ACTIVATION' || isAffirmative(text, intent)) {
        const link = buildTrialLink(input.phone)
        return {
          text: `Claro! Link do cadastro:\n\n👉 ${link}`,
          nextStatus: 'REPLIED',
          markMeeting: false,
          markHandoff: false,
          nextFlow: { step: 'done', answers: flow.answers },
          intent,
          markTrialLinkSent: true,
        }
      }
      if (input.leadMemory?.lifecycle === 'prospect_awaiting_trial_signup') {
        return buildProspectTrialNudgeReply({ name, phone: input.phone, intent, flow })
      }
      if (shouldSkipQualificationRestart(input.leadMemory)) {
        return buildStoreActiveReturnReply({ name, store, intent })
      }
      return {
        text:
          `Oi, ${name}! Posso explicar *preço depois do teste*, *WhatsApp com IA*, *Pix/cartão online*, *cupons/cashback* ou mandar o link dos *7 dias grátis*.\n\n` +
          `O que você quer saber?`,
        nextStatus: 'REPLIED',
        markMeeting: false,
        markHandoff: false,
        nextFlow: flow,
        intent,
      }
    }
  }
}
