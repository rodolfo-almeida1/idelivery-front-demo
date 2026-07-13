import { prisma } from '@/lib/prisma/client'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import { isSalesAgentSuppressedFromNotes } from '@/lib/marketing/sales-agent-policy'
import type { SalesWhatsAppIntegration } from '@/lib/marketing/sales-whatsapp'

export type SalesProspectSession = {
  phone: string
  pushName?: string | null
  internalNotes?: string | null
  status?: string
  updatedAt?: string
}

function normalizeProspectPhone(input: string): string {
  const digits = String(input || '').replace(/\D+/g, '')
  if (!digits) return ''
  if (digits.length >= 12 && digits.startsWith('55')) return digits
  if (digits.length >= 10) return `55${digits}`
  return digits
}

function readProspectMap(integration: SalesWhatsAppIntegration): Record<string, SalesProspectSession> {
  const raw = (integration as Record<string, unknown>).prospectByPhone
  if (!raw || typeof raw !== 'object') return {}
  return raw as Record<string, SalesProspectSession>
}

export async function getSalesProspectSession(
  phone: string
): Promise<{ integration: SalesWhatsAppIntegration; session: SalesProspectSession | null }> {
  const { getSalesWhatsAppIntegration, withSalesWhatsAppDefaults } = await import(
    '@/lib/marketing/sales-whatsapp'
  )
  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  const key = normalizeProspectPhone(phone)
  if (!key) return { integration, session: null }
  const map = readProspectMap(integration)
  const row = map[key]
  return { integration, session: row ? { ...row, phone: key } : null }
}

export async function upsertSalesProspectSession(input: {
  phone: string
  pushName?: string | null
  patchNotes?: (prev: string | null) => string | null
  status?: string
}): Promise<SalesProspectSession> {
  const { getSalesWhatsAppIntegration, saveSalesWhatsAppIntegration, withSalesWhatsAppDefaults } =
    await import('@/lib/marketing/sales-whatsapp')
  const key = normalizeProspectPhone(input.phone)
  const integration = withSalesWhatsAppDefaults(await getSalesWhatsAppIntegration())
  const map = { ...readProspectMap(integration) }
  const prev = map[key]
  const next: SalesProspectSession = {
    phone: key,
    pushName: input.pushName ?? prev?.pushName ?? null,
    internalNotes: input.patchNotes
      ? input.patchNotes(prev?.internalNotes ?? null)
      : prev?.internalNotes ?? null,
    status: input.status ?? prev?.status ?? 'REPLIED',
    updatedAt: new Date().toISOString(),
  }
  map[key] = next
  await saveSalesWhatsAppIntegration({
    ...integration,
    prospectByPhone: map,
  } as SalesWhatsAppIntegration)
  return next
}

export async function markSalesProspectHumanTakeover(phone: string, reason: string) {
  const nowIso = new Date().toISOString()
  await upsertSalesProspectSession({
    phone,
    status: 'HUMAN_ASSIGNED',
    patchNotes: (prev) => {
      const split = splitSalesContactInternalNotes(prev)
      const structured = {
        ...split.structured,
        humanTakeoverAt: nowIso,
        humanTakeoverReason: reason.slice(0, 120),
        agentPaused: true,
      }
      const tail = `[HANDOFF] ${nowIso} — prospecto (${reason.slice(0, 80)}). Agente pausado.`
      return mergeSalesContactInternalNotes(structured, [split.freeformTail, tail].filter(Boolean).join('\n'))
    },
  })
}

export async function isSalesProspectAgentSuppressed(phone: string): Promise<boolean> {
  const { session } = await getSalesProspectSession(phone)
  if (!session) return false
  if (session.status === 'HUMAN_ASSIGNED' || session.status === 'OPTOUT') return true
  return isSalesAgentSuppressedFromNotes(session.internalNotes ?? null)
}

export function getSalesProspectReplyContext(session: SalesProspectSession | null) {
  if (!session?.internalNotes) {
    return { lastAgentReplyAt: null as Date | null, lastHumanManualAt: null as Date | null }
  }
  const { structured } = splitSalesContactInternalNotes(session.internalNotes)
  const lastAgentReplyAt = structured.agentLastAutoReplyAt
    ? new Date(String(structured.agentLastAutoReplyAt))
    : null
  const lastHumanManualAt = structured.humanTakeoverAt
    ? new Date(String(structured.humanTakeoverAt))
    : null
  return { lastAgentReplyAt, lastHumanManualAt }
}

/** Copia qualificação do prospecto (mapa WhatsApp) para o contato comercial após criar a loja. */
export async function mergeProspectQualIntoContact(phone: string, tenantId: string) {
  const { session } = await getSalesProspectSession(phone)
  if (!session?.internalNotes) return

  const prospectStructured = splitSalesContactInternalNotes(session.internalNotes).structured
  const prospectFlow = prospectStructured.salesQualFlow
  const prospectProfile = prospectStructured.leadProfile
  const prospectLog = prospectStructured.conversationLog
  if (!prospectFlow && !prospectProfile && !prospectLog) return

  const contact = await (prisma as any).salesOnboardingContact.findUnique({
    where: { tenantId },
    select: { internalNotes: true },
  })
  if (!contact) return

  const { structured, freeformTail } = splitSalesContactInternalNotes(contact.internalNotes)
  const next = {
    ...structured,
    ...(prospectFlow ? { salesQualFlow: prospectFlow } : {}),
    ...(prospectProfile ? { leadProfile: prospectProfile } : {}),
    ...(prospectLog ? { conversationLog: prospectLog } : {}),
    prospectMergedAt: new Date().toISOString(),
  }
  const merged = mergeSalesContactInternalNotes(next, freeformTail)
  await (prisma as any).salesOnboardingContact.update({
    where: { tenantId },
    data: { internalNotes: merged },
  })
}

export async function patchSalesProspectAfterAgentReply(input: {
  phone: string
  summary: string
  nextStatus: string
  sendSuccess: boolean
  sendError: string | null
}) {
  const nowIso = new Date().toISOString()
  await upsertSalesProspectSession({
    phone: input.phone,
    status: input.sendSuccess ? input.nextStatus : 'FAILED',
    patchNotes: (prev) => {
      const split = splitSalesContactInternalNotes(prev)
      const structured = {
        ...split.structured,
        agentLastAutoReplyAt: nowIso,
        agentPaused: input.nextStatus === 'HUMAN_ASSIGNED' ? true : split.structured.agentPaused,
        humanTakeoverAt:
          input.nextStatus === 'HUMAN_ASSIGNED'
            ? (split.structured.humanTakeoverAt as string) || nowIso
            : split.structured.humanTakeoverAt,
      }
      const freeform = [split.freeformTail, input.summary].filter(Boolean).join('\n')
      const merged = mergeSalesContactInternalNotes(structured, freeform)
      return merged && merged.length > 3000 ? merged.slice(-3000) : merged
    },
  })
}
