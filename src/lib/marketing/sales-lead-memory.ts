import { prisma } from '@/lib/prisma/client'
import {
  readSalesQualFlowState,
  type SalesQualFlowState,
} from '@/lib/marketing/sales-agent-conversation'
import { readSalesLeadProfile, type SalesLeadProfile } from '@/lib/marketing/sales-lead-profile'
import {
  mergeSalesContactInternalNotes,
  splitSalesContactInternalNotes,
} from '@/lib/marketing/sales-contact-internal-notes'
import { getSalesProspectSession } from '@/lib/marketing/sales-prospect-session'
import { URLS } from '@/lib/constants/domains'

export type SalesLeadLifecycle =
  | 'prospect_new'
  | 'prospect_qualifying'
  | 'prospect_awaiting_trial_signup'
  | 'store_password_pending'
  | 'store_active'
  | 'store_legacy'

export type SalesLeadMemory = {
  lifecycle: SalesLeadLifecycle
  phone: string
  contactId: string | null
  tenantId: string | null
  tenantSlug: string | null
  storeName: string
  trialIntakeSubmittedAt: string | null
  provisioningStatus: string | null
  hasPassword: boolean
  onboardingCompleted: boolean
  qualFlow: SalesQualFlowState | null
  leadProfile: SalesLeadProfile
  trialLinkSentAt: string | null
  lastInboundAt: string | null
}

export function buildSalesPhoneLookupCandidates(incoming: string): Set<string> {
  const digits = String(incoming || '').replace(/\D+/g, '')
  const candidates = new Set<string>()
  if (!digits) return candidates
  candidates.add(digits)
  if (digits.startsWith('55') && digits.length > 11) candidates.add(digits.slice(2))
  if (digits.length >= 11) candidates.add(digits.slice(-11))
  if (digits.length >= 10) candidates.add(digits.slice(-10))
  return candidates
}

export function buildSalesPhoneWhereClause(incoming: string) {
  const candidates = buildSalesPhoneLookupCandidates(incoming)
  return Array.from(candidates).flatMap((phone) => [
    { phone: { endsWith: phone } },
    { phone: { equals: phone } },
  ])
}

export function deriveSalesLeadMemory(input: {
  phone: string
  internalNotes: string | null | undefined
  tenantId?: string | null
  tenantSlug?: string | null
  storeName?: string
  hasPassword?: boolean
  onboardingCompleted?: boolean
  contactId?: string | null
}): SalesLeadMemory {
  const { structured } = splitSalesContactInternalNotes(input.internalNotes)
  const qualFlow = readSalesQualFlowState(input.internalNotes)
  const trialIntakeSubmittedAt =
    typeof structured.trialIntakeSubmittedAt === 'string' ? structured.trialIntakeSubmittedAt : null
  const provisioningStatus =
    typeof structured.provisioningStatus === 'string' ? structured.provisioningStatus : null
  const trialLinkSentAt =
    typeof structured.trialLinkSentAt === 'string' ? structured.trialLinkSentAt : null
  const lastInboundAt =
    typeof structured.leadLastInboundAt === 'string' ? structured.leadLastInboundAt : null
  const tenantId = input.tenantId ?? null
  const hasPassword = Boolean(input.hasPassword)
  const onboardingCompleted = Boolean(input.onboardingCompleted)

  let lifecycle: SalesLeadLifecycle = 'prospect_new'

  if (tenantId && trialIntakeSubmittedAt) {
    lifecycle = hasPassword ? 'store_active' : 'store_password_pending'
    if (hasPassword && onboardingCompleted) lifecycle = 'store_active'
  } else if (tenantId) {
    lifecycle = hasPassword ? 'store_active' : 'store_legacy'
  } else if (qualFlow) {
    if (qualFlow.step === 'await_trial' || (qualFlow.step === 'done' && trialLinkSentAt)) {
      lifecycle = 'prospect_awaiting_trial_signup'
    } else if (qualFlow.step !== 'await_consent' && qualFlow.step !== 'done') {
      lifecycle = 'prospect_qualifying'
    } else if (qualFlow.step === 'done') {
      lifecycle = 'prospect_awaiting_trial_signup'
    }
  }

  return {
    lifecycle,
    phone: input.phone.replace(/\D+/g, ''),
    contactId: input.contactId ?? null,
    tenantId,
    tenantSlug: input.tenantSlug ?? null,
    storeName: input.storeName?.trim() || 'sua loja',
    trialIntakeSubmittedAt,
    provisioningStatus,
    hasPassword,
    onboardingCompleted,
    qualFlow,
    leadProfile: readSalesLeadProfile(input.internalNotes),
    trialLinkSentAt,
    lastInboundAt,
  }
}

export async function findSalesOnboardingContactByPhone(phone: string) {
  const ors = buildSalesPhoneWhereClause(phone)
  if (ors.length === 0) return null

  return (prisma as any).salesOnboardingContact.findFirst({
    where: { OR: ors },
    orderBy: { updatedAt: 'desc' },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          onboardingCompleted: true,
          users: {
            where: { role: 'TENANT_OWNER' },
            select: { password: true },
            take: 1,
          },
        },
      },
    },
  })
}

export async function loadSalesLeadMemoryByPhone(
  phone: string,
  prospectNotes?: string | null
): Promise<SalesLeadMemory> {
  const contact = await findSalesOnboardingContactByPhone(phone)
  const digits = phone.replace(/\D+/g, '')

  if (contact?.tenant) {
    const owner = contact.tenant.users?.[0]
    return deriveSalesLeadMemory({
      phone: digits,
      internalNotes: contact.internalNotes,
      tenantId: contact.tenant.id,
      tenantSlug: contact.tenant.slug,
      storeName: contact.tenant.name,
      hasPassword: Boolean(owner?.password),
      onboardingCompleted: contact.tenant.onboardingCompleted,
      contactId: contact.id,
    })
  }

  const { session } = await getSalesProspectSession(phone)
  const notes = contact?.internalNotes ?? prospectNotes ?? session?.internalNotes ?? null

  return deriveSalesLeadMemory({
    phone: digits,
    internalNotes: notes,
    storeName: 'sua loja',
    contactId: contact?.id ?? null,
  })
}

export function patchLeadMemoryInbound(
  internalNotes: string | null | undefined,
  extra?: Record<string, unknown>
): string | null {
  const { structured, freeformTail } = splitSalesContactInternalNotes(internalNotes)
  const next = {
    ...structured,
    leadLastInboundAt: new Date().toISOString(),
    ...extra,
  }
  return mergeSalesContactInternalNotes(next, freeformTail)
}

export function buildTrialLinkForPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `${URLS.APP}/ativar?phone=${encodeURIComponent(digits)}&ref=whatsapp_sales`
}

export function buildLoginUrl(slug?: string | null): string {
  if (slug) return `${URLS.APP}/login`
  return `${URLS.APP}/login`
}
