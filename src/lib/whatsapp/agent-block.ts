import type { Prisma } from '@prisma/client'
import { buildSessionContactVariants, getAllWhatsAppContactKeysForCustomer } from '@/lib/whatsapp/session-order-link'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export const PREF_WHATSAPP_AGENT_BLOCKED = 'whatsappAgentBlocked'

function parsePrefs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

export function isWhatsAppAgentBlocked(preferences: unknown): boolean {
  return parsePrefs(preferences)[PREF_WHATSAPP_AGENT_BLOCKED] === true
}

async function collectContactKeys(tenantId: string, contactId: string): Promise<string[]> {
  const raw = String(contactId || '').trim()
  if (!raw) return []
  const expanded = await getAllWhatsAppContactKeysForCustomer(tenantId, raw)
  return [...new Set([raw, ...buildSessionContactVariants(raw), ...expanded])].filter(Boolean).slice(0, 36)
}

export async function isWhatsAppAgentBlockedForContact(
  tenantId: string,
  contactId: string
): Promise<boolean> {
  const keys = await collectContactKeys(tenantId, contactId)
  for (const cid of keys) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    if (isWhatsAppAgentBlocked(row?.preferences)) return true
  }
  return false
}

export async function setWhatsAppAgentBlocked(
  tenantId: string,
  contactId: string,
  blocked: boolean
): Promise<void> {
  const keys = await collectContactKeys(tenantId, contactId)
  for (const cid of keys) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    const base = parsePrefs(row?.preferences)
    if (blocked) {
      base[PREF_WHATSAPP_AGENT_BLOCKED] = true
      base.blockedAt = new Date().toISOString()
    } else {
      delete base[PREF_WHATSAPP_AGENT_BLOCKED]
      delete base.blockedAt
    }
    const prefs = base as Prisma.InputJsonValue
    await prisma.whatsAppCustomerMemory.upsert({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      create: { tenantId, contactId: cid, preferences: prefs },
      update: { preferences: prefs },
    })
  }
}

/** Resolve contactId a partir de telefone (só dígitos). */
export function contactIdFromPhoneDigits(digits: string): string {
  const d = normalizeDigits(digits)
  return d.includes('@') ? d : `${d}@s.whatsapp.net`
}
