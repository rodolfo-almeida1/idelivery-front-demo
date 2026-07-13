/**
 * Agente de vendas autônomo — WhatsApp comercial (orquestrador planner/executor).
 */
import { prisma } from '@/lib/prisma/client'
import {
  evaluateAutonomousAgentGate,
  getSalesContactReplyContext,
  isHighPriorityIntent,
  isSalesContactAgentSuppressed,
  normalizeInboundText,
  patchSalesContactAfterAgentReply,
  detectSalesAgentIntent,
} from '@/lib/marketing/sales-agent-policy'
import { isSalesQualificationFlowActive, readSalesQualFlowState } from '@/lib/marketing/sales-agent-conversation'
import { runCommercialAgentTurn } from '@/lib/marketing/sales-commercial-orchestrator'
import {
  getSalesWhatsAppIntegration,
  sendSalesWhatsAppMessage,
  withSalesWhatsAppDefaults,
} from '@/lib/marketing/sales-whatsapp'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import {
  deriveSalesLeadMemory,
  findSalesOnboardingContactByPhone,
  loadSalesLeadMemoryByPhone,
  type SalesLeadMemory,
} from '@/lib/marketing/sales-lead-memory'
import { formatMetricsForCrm, readSalesAgentMetrics } from '@/lib/marketing/sales-agent-metrics'
import {
  getSalesProspectReplyContext,
  getSalesProspectSession,
  isSalesProspectAgentSuppressed,
  patchSalesProspectAfterAgentReply,
  upsertSalesProspectSession,
} from '@/lib/marketing/sales-prospect-session'

const STORE_VOLUME_REGEX = /\b(pedidos|volume|entregas|ticket|bairro|cidade|equipe)\b/i

function buildSummary(input: {
  intent: string
  message: string
  markMeeting: boolean
  markHandoff: boolean
  plannerLlm?: boolean
}) {
  const tags: string[] = ['AGENTE_AUTONOMO', 'ORQUESTRADOR']
  if (input.markMeeting) tags.push('MEETING')
  if (input.markHandoff) tags.push('HANDOFF')
  if (isHighPriorityIntent(input.intent as any)) tags.push('PRIORIDADE')
  if (input.plannerLlm) tags.push('PLANNER_LLM')
  if (STORE_VOLUME_REGEX.test(input.message)) tags.push('QUALIFICACAO_RICA')
  return `[${tags.join('|')}] Intencao=${input.intent}; Mensagem="${input.message.slice(0, 280)}"`
}

async function executeSalesAgentTurn(input: {
  phone: string
  leadName: string
  storeName: string
  tenantId: string | null
  internalNotes: string | null
  inboundMessage: string
  integration: ReturnType<typeof withSalesWhatsAppDefaults>
  contactIdForGate: string
  salesContactId?: string | null
  contactStatus: string
  lastAgentReplyAt: Date | null
  lastHumanManualAt: Date | null
  leadMemory?: SalesLeadMemory | null
  shouldAbortSend?: () => Promise<boolean>
  onAfterReply?: (payload: {
    summary: string
    replyText: string
    nextStatus: string
    sendSuccess: boolean
    sendError: string | null
    nextNotes: string | null
  }) => Promise<void>
}) {
  const text = normalizeInboundText(input.inboundMessage)
  if (!text) return { handled: false as const, reason: 'empty_message' as const }

  const flow = readSalesQualFlowState(input.internalNotes)
  const intent = detectSalesAgentIntent(text)

  const gate = evaluateAutonomousAgentGate({
    integration: input.integration,
    contact: {
      id: input.contactIdForGate,
      status: input.contactStatus,
      internalNotes: input.internalNotes,
    },
    inboundMessage: text,
    intent,
    lastAgentReplyAt: input.lastAgentReplyAt,
    lastHumanManualAt: input.lastHumanManualAt,
    qualificationFlowActive: isSalesQualificationFlowActive(flow),
  })

  if (!gate.allow) {
    return { handled: false as const, reason: gate.reason as string }
  }

  const { structured } = splitSalesContactInternalNotes(input.internalNotes)
  if (intent === 'TRIAL_ACTIVATION' && structured.trialIntakeSubmittedAt) {
    return { handled: false as const, reason: 'trial_intake_already_submitted' as const }
  }

  const turn = await runCommercialAgentTurn({
    inboundMessage: text,
    leadName: input.leadName,
    storeName: input.storeName,
    phone: input.phone,
    tenantId: input.tenantId,
    internalNotes: input.internalNotes,
    contactId: input.salesContactId ?? null,
    leadMemory: input.leadMemory,
    commercialLlmEnabled: input.integration.commercialLlmEnabled,
  })

  const sendResult = await sendSalesWhatsAppMessage({
    toPhone: input.phone,
    message: turn.text,
    integration: input.integration,
    humanized: true,
    shouldAbortSend: input.shouldAbortSend,
  })

  if (!sendResult.success && sendResult.error === 'suppressed_human_takeover') {
    return { handled: false as const, reason: 'human_takeover_late' as const }
  }

  const metrics = readSalesAgentMetrics(turn.nextNotes)
  const summary = [
    buildSummary({
      intent: turn.intent,
      message: text,
      markMeeting: turn.markMeeting,
      markHandoff: turn.markHandoff,
      plannerLlm: turn.plannerUsedLlm,
    }),
    formatMetricsForCrm(metrics),
  ].join(' ')

  if (input.onAfterReply) {
    await input.onAfterReply({
      summary,
      replyText: turn.text,
      nextStatus: turn.nextStatus,
      sendSuccess: sendResult.success,
      sendError: sendResult.error || null,
      nextNotes: turn.nextNotes,
    })
  }

  if (!sendResult.success) {
    console.warn('[Sales Autonomous Agent] falha envio:', sendResult.error)
  }

  return {
    handled: true as const,
    success: sendResult.success,
    intent: turn.intent,
    replyText: turn.text,
    meetingRequested: turn.markMeeting,
    handoffRequested: turn.markHandoff,
  }
}

export async function handleSalesAutonomousProspectAgent(input: {
  phone: string
  inboundMessage: string
  pushName?: string | null
}) {
  const phone = input.phone.replace(/\D+/g, '')
  if (phone.length < 10) return { handled: false as const, reason: 'invalid_phone' as const }

  const linkedContact = await findSalesOnboardingContactByPhone(phone)
  if (linkedContact?.id) {
    return handleSalesAutonomousAgent({
      contactId: linkedContact.id,
      inboundMessage: input.inboundMessage,
    })
  }

  const { integration: loadedIntegration, session: existing } = await getSalesProspectSession(phone)
  const integration = withSalesWhatsAppDefaults(loadedIntegration)

  await upsertSalesProspectSession({
    phone,
    pushName: input.pushName,
    status: existing?.status === 'OPTOUT' ? 'OPTOUT' : 'REPLIED',
  })

  const { session } = await getSalesProspectSession(phone)
  if (!session) return { handled: false as const, reason: 'prospect_session_missing' as const }

  const replyContext = getSalesProspectReplyContext(session)
  const leadName = session.pushName || input.pushName || 'Visitante'
  const leadMemory = await loadSalesLeadMemoryByPhone(phone, session.internalNotes ?? null)

  const result = await executeSalesAgentTurn({
    phone,
    leadName,
    storeName: leadMemory.storeName,
    tenantId: leadMemory.tenantId,
    internalNotes: session.internalNotes ?? null,
    inboundMessage: input.inboundMessage,
    integration,
    contactIdForGate: `prospect:${phone}`,
    salesContactId: null,
    contactStatus: session.status || 'REPLIED',
    lastAgentReplyAt: replyContext.lastAgentReplyAt,
    lastHumanManualAt: replyContext.lastHumanManualAt,
    leadMemory,
    shouldAbortSend: () => isSalesProspectAgentSuppressed(phone),
    onAfterReply: async ({ summary, nextStatus, sendSuccess, sendError, nextNotes }) => {
      await patchSalesProspectAfterAgentReply({
        phone,
        summary,
        nextStatus,
        sendSuccess,
        sendError,
      })
      if (nextNotes) {
        await upsertSalesProspectSession({
          phone,
          patchNotes: (prev) => {
            const { freeformTail } = splitSalesContactInternalNotes(prev)
            const { structured } = splitSalesContactInternalNotes(nextNotes)
            return mergeSalesContactInternalNotes(structured, freeformTail)
          },
        })
      }
    },
  })

  if (!result.handled && result.reason) {
    console.warn('[Sales Autonomous Agent] prospect bloqueado:', result.reason, {
      phone: phone.slice(-4),
    })
  }

  return result.handled
    ? { ...result, prospect: true as const }
    : { handled: false as const, reason: result.reason as string }
}

export async function handleSalesAutonomousAgent(input: {
  contactId: string
  inboundMessage: string
}) {
  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { id: input.contactId },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          onboardingCompleted: true,
          users: {
            where: { role: 'TENANT_OWNER' },
            select: { name: true, password: true },
            take: 1,
          },
        },
      },
    },
  })
  if (!contact) return { handled: false as const, reason: 'contact_not_found' as const }

  const replyContext = await getSalesContactReplyContext(contact.id)
  const owner = contact.tenant?.users?.[0]
  const leadName = owner?.name || contact.tenant?.name || 'Lead'
  const now = new Date()
  const leadMemory = deriveSalesLeadMemory({
    phone: (contact.phone || '').replace(/\D+/g, ''),
    internalNotes: contact.internalNotes,
    tenantId: contact.tenant?.id ?? null,
    tenantSlug: contact.tenant?.slug ?? null,
    storeName: contact.tenant?.name || '',
    hasPassword: Boolean(owner?.password),
    onboardingCompleted: contact.tenant?.onboardingCompleted,
    contactId: contact.id,
  })

  const result = await executeSalesAgentTurn({
    phone: contact.phone || '',
    leadName,
    storeName: contact.tenant?.name || '',
    tenantId: contact.tenant?.id ?? null,
    internalNotes: contact.internalNotes,
    inboundMessage: input.inboundMessage,
    integration,
    contactIdForGate: contact.id,
    salesContactId: contact.id,
    contactStatus: contact.status,
    lastAgentReplyAt: replyContext.lastAgentReplyAt,
    lastHumanManualAt: replyContext.lastHumanManualAt,
    leadMemory,
    shouldAbortSend: () => isSalesContactAgentSuppressed(contact.id),
    onAfterReply: async ({ summary, replyText, nextStatus, sendSuccess, sendError, nextNotes }) => {
      const text = normalizeInboundText(input.inboundMessage)
      await (prisma as any).salesOnboardingMessage.create({
        data: {
          contactId: contact.id,
          stage: 'MANUAL',
          variant: 'AGENT_INBOUND',
          message: `INBOUND: ${text}`,
          wasSuccessful: true,
          sentAt: now,
          repliedAt: now,
        },
      })
      await (prisma as any).salesOnboardingMessage.create({
        data: {
          contactId: contact.id,
          stage: 'MANUAL',
          variant:
            summary.includes('MEETING') ? 'AGENT_MEETING' : summary.includes('HANDOFF') ? 'AGENT_HANDOFF' : 'AGENT_REPLY',
          message: replyText,
          wasSuccessful: sendSuccess,
          error: sendSuccess ? null : sendError,
          sentAt: now,
        },
      })
      await patchSalesContactAfterAgentReply({
        contactId: contact.id,
        previousNotes: nextNotes ?? contact.internalNotes,
        summary,
        nextStatus,
        sendSuccess,
        sendError,
      })
    },
  })

  if (!result.handled && result.reason) {
    console.warn('[Sales Autonomous Agent] lead bloqueado:', result.reason, { contactId: contact.id })
  }

  return result
}
