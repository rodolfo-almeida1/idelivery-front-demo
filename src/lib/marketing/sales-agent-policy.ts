import { prisma } from '@/lib/prisma/client'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import type { SalesWhatsAppIntegration } from '@/lib/marketing/sales-whatsapp'

export type SalesAgentIntent =
  | 'OPTOUT'
  | 'OBJECTION_PRICE'
  | 'OBJECTION_TIME'
  | 'MEETING_REQUEST'
  | 'HUMAN_HANDOFF'
  | 'TRIAL_ACTIVATION'
  | 'GREETING'
  | 'QUALIFICATION'

const TRIAL_ACTIVATION_REGEX =
  /\b(quero testar|quero começar|quero comecar|ativar|ativar agora|7 dias|sete dias|começar agora|comecar agora|fazer trial|criar loja|abrir loja|testar grátis|testar gratis|quero o teste|iniciar teste|começar teste|comecar teste|link do trial|link de ativação|link de ativacao)\b/i

const OPT_OUT_REGEX = /\b(parar|pare|sair|cancelar|não quero|nao quero|sem mensagens|remover|descadastr)\b/i
const PRICE_OBJECTION_REGEX =
  /\b(caro|caro demais|preço|preco|valor|mensalidade|taxa|comissão|comissao|custa|quanto custa|quanto é|quanto fica|quanto pago|plano mensal)\b/i
const TIME_OBJECTION_REGEX = /\b(sem tempo|depois|mais tarde|corrido|ocupado|agora não|agora nao)\b/i
const MEETING_REGEX = /\b(demo|demonstração|demonstracao|reuni[aã]o|agendar|agenda|chamada|ligar)\b/i
const HANDOFF_REGEX =
  /\b(humano|vendedor|consultor|atendente|falar com alguém|falar com alguem|pessoa real|me liga|me chama)\b/i
const GREETING_ONLY_REGEX =
  /^(oi|olá|ola|oie|e aí|eae|opa|hey|hello|hi|bom dia|boa tarde|boa noite|tudo bem|td bem|blz\??)[\s!.?🙂😊👋]*$/i
const GREETING_IN_MESSAGE_REGEX = /\b(bom dia|boa tarde|boa noite|oi|olá|ola|oie|e aí|eae|opa)\b/i
const DIRECT_QUESTION_REGEX =
  /\?|(?:\b)(consegue|conseguem|dá pra|da pra|pode|entrega|entregar|hoje|amanhã|amanha|horário|horario|funciona|aberto|fechado|quanto tempo|quando)(?:\b)/i
const SHORT_ACK_REGEX =
  /^(\d{1,2}|sim|não|nao|ok|blz|beleza|valeu|obrigad[oa]|show|perfeito|isso|ta|tá|certo|fechado|pode ser)[\s!.?]*$/i
const EMOJI_ONLY_REGEX =
  /^[\s👍👋🙏😊🙂✅❤️🔥💚💙🎉]+$/

const HIGH_PRIORITY_INTENTS = new Set<SalesAgentIntent>([
  'OPTOUT',
  'MEETING_REQUEST',
  'HUMAN_HANDOFF',
  'TRIAL_ACTIVATION',
])

export function normalizeInboundText(input: string) {
  return String(input || '').trim()
}

export function messageContainsGreeting(message: string): boolean {
  const text = normalizeInboundText(message)
  return GREETING_ONLY_REGEX.test(text) || GREETING_IN_MESSAGE_REGEX.test(text)
}

export function messageLooksLikeDirectQuestion(message: string): boolean {
  const text = normalizeInboundText(message)
  if (!text || text.length < 8) return false
  return DIRECT_QUESTION_REGEX.test(text)
}

/** Saudação contextual (Bom dia / Boa tarde / Boa noite) a partir do texto do lead. */
export function pickPortugueseGreetingForMessage(message: string): string {
  const text = normalizeInboundText(message).toLowerCase()
  if (/\bboa noite\b/.test(text)) return 'Boa noite'
  if (/\bboa tarde\b/.test(text)) return 'Boa tarde'
  if (/\bbom dia\b/.test(text)) return 'Bom dia'
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function isSalesAgentSuppressedFromNotes(internalNotes: string | null | undefined): boolean {
  const { structured } = splitSalesContactInternalNotes(internalNotes)
  return structured.agentPaused === true || Boolean(structured.humanTakeoverAt)
}

export function detectSalesAgentIntent(message: string): SalesAgentIntent {
  const text = normalizeInboundText(message)
  if (/^1$/.test(text)) return 'HUMAN_HANDOFF'
  if (OPT_OUT_REGEX.test(text)) return 'OPTOUT'
  if (MEETING_REGEX.test(text)) return 'MEETING_REQUEST'
  if (HANDOFF_REGEX.test(text)) return 'HUMAN_HANDOFF'
  if (TRIAL_ACTIVATION_REGEX.test(text)) return 'TRIAL_ACTIVATION'
  if (PRICE_OBJECTION_REGEX.test(text)) return 'OBJECTION_PRICE'
  if (TIME_OBJECTION_REGEX.test(text)) return 'OBJECTION_TIME'
  if (GREETING_ONLY_REGEX.test(text)) return 'GREETING'
  if (SHORT_ACK_REGEX.test(text) || EMOJI_ONLY_REGEX.test(text)) return 'GREETING'
  return 'QUALIFICATION'
}

export function isHighPriorityIntent(intent: SalesAgentIntent) {
  return HIGH_PRIORITY_INTENTS.has(intent)
}

export type SalesAgentGateResult =
  | { allow: true }
  | { allow: false; reason: string }

export function evaluateAutonomousAgentGate(input: {
  integration: SalesWhatsAppIntegration & {
    autonomousInboundEnabled: boolean
    autonomousReplyCooldownMinutes: number
  }
  contact: {
    id: string
    status: string
    internalNotes: string | null
  }
  inboundMessage: string
  intent: SalesAgentIntent
  lastAgentReplyAt: Date | null
  lastHumanManualAt: Date | null
  /** Qualificação em andamento (perguntas uma a uma) — ignora cooldown/saudação repetida. */
  qualificationFlowActive?: boolean
}): SalesAgentGateResult {
  if (!input.integration.enabled) {
    return { allow: false, reason: 'channel_disabled' }
  }
  if (!input.integration.autonomousInboundEnabled) {
    return { allow: false, reason: 'autonomous_inbound_disabled' }
  }

  const { structured } = splitSalesContactInternalNotes(input.contact.internalNotes)
  if (structured.agentPaused === true || structured.humanTakeoverAt) {
    return { allow: false, reason: 'human_takeover' }
  }

  if (input.contact.status === 'OPTOUT') {
    return { allow: false, reason: 'optout' }
  }
  if (input.contact.status === 'HUMAN_ASSIGNED') {
    return { allow: false, reason: 'human_assigned' }
  }

  if (
    input.lastHumanManualAt &&
    (!input.lastAgentReplyAt || input.lastHumanManualAt.getTime() > input.lastAgentReplyAt.getTime())
  ) {
    return { allow: false, reason: 'human_replied_after_bot' }
  }

  const text = normalizeInboundText(input.inboundMessage)
  if (text.length < 2) {
    return { allow: false, reason: 'message_too_short' }
  }

  const inQualFlow = Boolean(input.qualificationFlowActive)

  if (!inQualFlow && !isHighPriorityIntent(input.intent)) {
    const cooldownMs = Math.max(5, input.integration.autonomousReplyCooldownMinutes) * 60_000
    if (input.lastAgentReplyAt) {
      const elapsed = Date.now() - input.lastAgentReplyAt.getTime()
      if (elapsed < cooldownMs) {
        return { allow: false, reason: 'cooldown' }
      }
    }
  }

  if (!inQualFlow && input.intent === 'GREETING' && input.lastAgentReplyAt) {
    const elapsed = Date.now() - input.lastAgentReplyAt.getTime()
    if (elapsed < 20 * 60_000) {
      return { allow: false, reason: 'greeting_dedup' }
    }
  }

  return { allow: true }
}

export async function markSalesContactHumanTakeover(
  contactId: string,
  reason: string
): Promise<void> {
  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { id: contactId },
    select: { id: true, status: true, internalNotes: true },
  })
  if (!contact) return

  const split = splitSalesContactInternalNotes(contact.internalNotes)
  const nowIso = new Date().toISOString()
  const nextStructured: Record<string, unknown> = {
    ...split.structured,
    humanTakeoverAt: nowIso,
    humanTakeoverReason: reason.slice(0, 120),
    agentPaused: true,
  }

  const tailLine = `[HANDOFF] ${nowIso} — atendimento humano (${reason.slice(0, 80)}). Agente autônomo pausado.`
  const freeform = [split.freeformTail, tailLine].filter(Boolean).join('\n')

  await (prisma as any).salesOnboardingContact.update({
    where: { id: contactId },
    data: {
      status: contact.status === 'OPTOUT' ? 'OPTOUT' : 'HUMAN_ASSIGNED',
      internalNotes: mergeSalesContactInternalNotes(nextStructured, freeform),
      lastError: null,
    },
  })
}

export async function getSalesContactReplyContext(contactId: string) {
  const [lastAgent, lastHuman, contact] = await Promise.all([
    (prisma as any).salesOnboardingMessage.findFirst({
      where: {
        contactId,
        wasSuccessful: true,
        variant: { in: ['AGENT_REPLY', 'AGENT_MEETING', 'AGENT_HANDOFF'] },
      },
      orderBy: { sentAt: 'desc' },
      select: { sentAt: true },
    }),
    (prisma as any).salesOnboardingMessage.findFirst({
      where: {
        contactId,
        wasSuccessful: true,
        stage: 'MANUAL',
        variant: null,
      },
      orderBy: { sentAt: 'desc' },
      select: { sentAt: true },
    }),
    (prisma as any).salesOnboardingContact.findUnique({
      where: { id: contactId },
      select: { internalNotes: true },
    }),
  ])

  const { structured } = splitSalesContactInternalNotes(contact?.internalNotes ?? null)
  const humanFromNotes =
    typeof structured.humanTakeoverAt === 'string'
      ? new Date(structured.humanTakeoverAt)
      : null
  const humanNoteMs =
    humanFromNotes && !Number.isNaN(humanFromNotes.getTime()) ? humanFromNotes.getTime() : 0
  const humanMsgMs = lastHuman?.sentAt ? new Date(lastHuman.sentAt).getTime() : 0
  const lastHumanMs = Math.max(humanNoteMs, humanMsgMs)

  return {
    lastAgentReplyAt: lastAgent?.sentAt ? new Date(lastAgent.sentAt) : null,
    lastHumanManualAt: lastHumanMs > 0 ? new Date(lastHumanMs) : null,
  }
}

export async function isSalesContactAgentSuppressed(contactId: string): Promise<boolean> {
  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { id: contactId },
    select: { status: true, internalNotes: true },
  })
  if (!contact) return false
  if (contact.status === 'HUMAN_ASSIGNED' || contact.status === 'OPTOUT') return true
  return isSalesAgentSuppressedFromNotes(contact.internalNotes)
}

export async function patchSalesContactAfterAgentReply(input: {
  contactId: string
  previousNotes: string | null
  summary: string
  nextStatus: string
  sendSuccess: boolean
  sendError: string | null
}) {
  const split = splitSalesContactInternalNotes(input.previousNotes)
  const nowIso = new Date().toISOString()
  const nextStructured: Record<string, unknown> = {
    ...split.structured,
    agentLastAutoReplyAt: nowIso,
    agentPaused: input.nextStatus === 'HUMAN_ASSIGNED' ? true : split.structured.agentPaused,
    humanTakeoverAt:
      input.nextStatus === 'HUMAN_ASSIGNED'
        ? (split.structured.humanTakeoverAt as string) || nowIso
        : split.structured.humanTakeoverAt,
  }

  const freeform = [split.freeformTail, input.summary].filter(Boolean).join('\n')

  const mergedNotes = mergeSalesContactInternalNotes(nextStructured, freeform)
  const notesPayload =
    mergedNotes && mergedNotes.length > 3000 ? mergedNotes.slice(-3000) : mergedNotes

  await (prisma as any).salesOnboardingContact.update({
    where: { id: input.contactId },
    data: {
      status: input.sendSuccess ? input.nextStatus : 'FAILED',
      internalNotes: notesPayload,
      lastAttemptAt: new Date(),
      attempts: { increment: input.sendSuccess ? 0 : 1 },
      lastError: input.sendSuccess ? null : input.sendError || 'Falha no agente autônomo',
    },
  })
}
