/**
 * Orquestrador do agente comercial WhatsApp (planner → executor → validator + memória).
 * Não usar no agente das lojas/tenants.
 */
import { advanceSalesConversation, writeSalesQualFlowToNotes, type SalesQualFlowState } from '@/lib/marketing/sales-agent-conversation'
import { polishSalesOutboundText } from '@/lib/marketing/sales-agent-copy'
import { executeSalesAgentPlan, type SalesAgentTurnReply } from '@/lib/marketing/sales-agent-executor'
import { planSalesAgentTurn } from '@/lib/marketing/sales-agent-planner'
import { validateSalesAgentReply } from '@/lib/marketing/sales-agent-validator'
import {
  appendInboundToLog,
  appendOutboundToLog,
  mergeConversationHistory,
  updateRollingSummary,
  writeConversationLog,
  type SalesConversationLog,
} from '@/lib/marketing/sales-conversation-history'
import {
  extractProfileFromInbound,
  formatProfileForPrompt,
  mergeSalesLeadProfile,
  readSalesLeadProfile,
  syncQualFlowFromProfile,
  writeSalesLeadProfile,
  type SalesLeadProfile,
} from '@/lib/marketing/sales-lead-profile'
import { patchSalesAgentMetrics } from '@/lib/marketing/sales-agent-metrics'
import { patchLeadMemoryInbound, type SalesLeadMemory } from '@/lib/marketing/sales-lead-memory'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'

export type CommercialAgentTurnInput = {
  inboundMessage: string
  leadName: string
  storeName: string
  phone: string
  tenantId: string | null
  internalNotes: string | null
  contactId?: string | null
  leadMemory?: SalesLeadMemory | null
  commercialLlmEnabled?: boolean
}

export type CommercialAgentTurnResult = SalesAgentTurnReply & {
  nextNotes: string | null
  plannerUsedLlm: boolean
}

async function buildRuleFallback(input: CommercialAgentTurnInput): Promise<SalesAgentTurnReply> {
  const rule = await advanceSalesConversation({
    inboundMessage: input.inboundMessage,
    leadName: input.leadName,
    storeName: input.storeName,
    phone: input.phone,
    tenantId: input.tenantId,
    internalNotes: input.internalNotes,
    leadMemory: input.leadMemory,
  })
  return {
    text: rule.text,
    nextStatus: rule.nextStatus,
    markMeeting: rule.markMeeting,
    markHandoff: rule.markHandoff,
    nextFlow: rule.nextFlow,
    intent: rule.intent,
    markTrialLinkSent: rule.markTrialLinkSent,
  }
}

function finalizeStructuredNotes(input: {
  baseNotes: string | null
  profile: SalesLeadProfile
  log: SalesConversationLog
  flow: SalesQualFlowState | null
  metricsPatch: Parameters<typeof patchSalesAgentMetrics>[1]
  leadMemory?: SalesLeadMemory | null
  markTrialLinkSent?: boolean
  handoffSummary?: string
}): string | null {
  let notes = writeSalesLeadProfile(input.baseNotes, input.profile)
  notes = writeConversationLog(notes, input.log)
  notes = writeSalesQualFlowToNotes(notes, input.flow)
  notes = patchSalesAgentMetrics(notes, input.metricsPatch)

  const patch: Record<string, unknown> = { leadLastInboundAt: new Date().toISOString() }
  if (input.leadMemory?.lifecycle) patch.leadLifecycleStage = input.leadMemory.lifecycle
  if (input.markTrialLinkSent) patch.trialLinkSentAt = new Date().toISOString()
  notes = patchLeadMemoryInbound(notes ?? input.baseNotes, patch)

  if (input.handoffSummary) {
    const { structured, freeformTail } = splitSalesContactInternalNotes(notes)
    const tail = [freeformTail, `[HANDOFF_RESUMO] ${input.handoffSummary.slice(0, 400)}`]
      .filter(Boolean)
      .join('\n')
    notes = mergeSalesContactInternalNotes(structured, tail)
  }

  return notes
}

export async function runCommercialAgentTurn(
  input: CommercialAgentTurnInput
): Promise<CommercialAgentTurnResult> {
  const inbound = input.inboundMessage.trim()
  const llmEnabled = input.commercialLlmEnabled !== false

  let profile = readSalesLeadProfile(input.internalNotes)
  let history = await mergeConversationHistory({
    internalNotes: input.internalNotes,
    contactId: input.contactId,
  })
  history = appendInboundToLog(history, inbound)

  profile = mergeSalesLeadProfile(
    profile,
    extractProfileFromInbound({
      message: inbound,
      profile,
      lastAgentQuestion: profile.lastAgentQuestion,
    })
  )

  const plan = await planSalesAgentTurn({
    inbound,
    leadName: input.leadName,
    storeName: input.storeName,
    profile,
    history,
    memory: input.leadMemory,
    llmEnabled,
  })

  const draft = await executeSalesAgentPlan({
    plan,
    inbound,
    leadName: input.leadName,
    storeName: input.storeName,
    phone: input.phone,
    profile,
    history,
    memory: input.leadMemory,
    tenantId: input.tenantId,
    llmEnabled,
  })

  const fallback = await buildRuleFallback(input)
  const nameAlreadyUsed = Boolean(profile.nameUsedInConversation)
  const validated = validateSalesAgentReply({
    reply: draft,
    leadName: input.leadName,
    nameAlreadyUsed,
    fallbackText: fallback.text,
  })

  let reply = validated.reply
  if (validated.usedFallback) {
    reply = {
      ...fallback,
      text: polishSalesOutboundText(fallback.text, input.leadName, nameAlreadyUsed),
    }
  }

  if (reply.markNameUsed) {
    profile = mergeSalesLeadProfile(profile, { nameUsedInConversation: true })
  }
  if (reply.lastAgentQuestion) {
    profile = mergeSalesLeadProfile(profile, { lastAgentQuestion: reply.lastAgentQuestion })
  }
  if (reply.topicExplained) {
    profile = mergeSalesLeadProfile(profile, { topicsExplained: [reply.topicExplained] })
  }

  history = appendOutboundToLog(history, reply.text)
  const summary = await updateRollingSummary({
    log: history,
    inbound,
    outbound: reply.text,
    profileSummary: formatProfileForPrompt(profile, input.storeName),
    llmEnabled,
  })
  history = { ...history, summary }

  const synced = syncQualFlowFromProfile(profile, reply.nextFlow)
  const nextFlow: SalesQualFlowState = {
    step: synced.step as SalesQualFlowState['step'],
    answers: synced.answers,
    nameUsed: synced.nameUsed,
  }

  const nextNotes = finalizeStructuredNotes({
    baseNotes: input.internalNotes,
    profile,
    log: history,
    flow: nextFlow,
    metricsPatch: {
      increment: {
        inboundCount: 1,
        outboundCount: 1,
        commercialAnswers: plan.action === 'answer_commercial' ? 1 : 0,
        handoffs: reply.markHandoff ? 1 : 0,
        trialLinksSent: reply.markTrialLinkSent ? 1 : 0,
        validationFallbacks: validated.usedFallback ? 1 : 0,
        plannerLlm: plan.usedLlm ? 1 : 0,
        plannerRule: plan.usedLlm ? 0 : 1,
      },
      lastInboundAt: new Date().toISOString(),
      lastOutboundAt: new Date().toISOString(),
    },
    leadMemory: input.leadMemory,
    markTrialLinkSent: reply.markTrialLinkSent,
    handoffSummary: reply.handoffSummary,
  })

  return {
    ...reply,
    nextFlow,
    nextNotes,
    plannerUsedLlm: plan.usedLlm,
  }
}
