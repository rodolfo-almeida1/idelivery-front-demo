import { createHash, randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma/client'
import {
  normalizeDigits,
  normalizeToBrazilPhoneDigitsForUrl,
  orderSourceWhatsAppLinkValue,
} from '@/lib/utils/brazil-phone'
import {
  findConversationContactIdsByDigitVariants,
  linkLastOrderToWhatsAppSession,
} from '@/lib/whatsapp/session-order-link'
import { buildBrazilOrderPhoneDigitVariants } from '@/lib/utils/brazil-phone'
import { resolveMemoryContactId } from '@/lib/whatsapp/resolve-conversation-contact'

/** Lista de hashes de textos enviados pela API de integração (evita marcar handoff no eco `fromMe` do bot). */
const PREF_INTEGRATION_OUT = '_waIntegrationOut'

/** Último pedido notificado ao cliente por este canal (fallback quando telefone no pedido ≠ lookup por WA). */
export const WA_PREF_LAST_NOTIFIED_ORDER = '_waLastNotifiedOrder'

export function getLastNotifiedOrderIdFromPreferences(
  preferences: unknown,
  maxAgeMs = 72 * 60 * 60 * 1000
): string | null {
  const p =
    preferences && typeof preferences === 'object' && !Array.isArray(preferences)
      ? (preferences as Record<string, unknown>)
      : {}
  const raw = p[WA_PREF_LAST_NOTIFIED_ORDER]
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as { id?: unknown; at?: unknown }
  const id = typeof obj.id === 'string' ? obj.id.trim() : ''
  if (!id) return null
  const at = typeof obj.at === 'string' ? obj.at : null
  if (at) {
    const t = new Date(at).getTime()
    if (!Number.isFinite(t) || Date.now() - t > maxAgeMs) return null
  }
  return id
}

export function normalizeOutboundBody(text: string): string {
  return String(text || '').replace(/\r/g, '').trim().replace(/\s+/g, ' ')
}

export function hashIntegrationOutboundBody(text: string): string {
  const n = normalizeOutboundBody(text)
  return createHash('sha256').update(n, 'utf8').digest('hex').slice(0, 24)
}

function parsePrefs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

async function mergeWaMemoryPrefs(
  tenantId: string,
  contactId: string,
  mutator: (p: Record<string, unknown>) => Record<string, unknown>
) {
  const row = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { preferences: true },
  })
  const base = parsePrefs(row?.preferences)
  const next = mutator(base)
  await prisma.whatsAppCustomerMemory.upsert({
    where: { tenantId_contactId: { tenantId, contactId } },
    create: {
      id: randomUUID(),
      tenantId,
      contactId,
      preferences: next as object,
    },
    update: { preferences: next as object },
  })
}

type OutEntry = { h: string; at: string }

function cleanOutList(list: OutEntry[]): OutEntry[] {
  const cutoff = Date.now() - 10 * 60 * 1000
  return list.filter((x) => x && typeof x.h === 'string' && new Date(x.at).getTime() >= cutoff)
}

/** Chamar imediatamente antes do POST ao bot (reduz corrida com o webhook `fromMe`). */
export async function registerIntegrationOutboundPending(
  tenantId: string,
  phoneLike: string,
  text: string
): Promise<void> {
  const h = hashIntegrationOutboundBody(text)
  const contactId = await resolveMemoryContactId(tenantId, phoneLike)
  await mergeWaMemoryPrefs(tenantId, contactId, (p) => {
    const raw = p[PREF_INTEGRATION_OUT]
    const list = cleanOutList(Array.isArray(raw) ? (raw as OutEntry[]) : [])
    list.push({ h, at: new Date().toISOString() })
    while (list.length > 20) list.shift()
    return { ...p, [PREF_INTEGRATION_OUT]: list }
  })
}

/**
 * Associa o pedido ao contato WhatsApp resolvido pelo telefone (mesma lógica do outbound).
 * Permite que get_order_status encontre o pedido mesmo com divergência em customerPhone.
 */
export async function rememberNotifiedOrderForPhone(
  tenantId: string,
  phoneLike: string,
  orderId: string
): Promise<void> {
  const id = String(orderId || '').trim()
  if (!id) return
  const baseContactId = await resolveMemoryContactId(tenantId, phoneLike)
  if (!baseContactId) return

  const digitSlice = [...new Set(buildBrazilOrderPhoneDigitVariants(phoneLike))].slice(0, 40)
  const fromConvs =
    digitSlice.length > 0 ? await findConversationContactIdsByDigitVariants(tenantId, digitSlice) : []
  const fromMem =
    digitSlice.length > 0
      ? await prisma.whatsAppCustomerMemory.findMany({
          where: { tenantId, phone: { in: digitSlice } },
          select: { contactId: true },
        })
      : []
  const memoryTargets = [
    ...new Set(
      [baseContactId, ...fromConvs, ...fromMem.map((m) => m.contactId)].filter(
        (x): x is string => Boolean(x && String(x).trim())
      )
    ),
  ]

  for (const contactId of memoryTargets) {
    await mergeWaMemoryPrefs(tenantId, contactId, (p) => ({
      ...p,
      [WA_PREF_LAST_NOTIFIED_ORDER]: { id, at: new Date().toISOString() },
    }))
  }

  const ndPhone = normalizeDigits(phoneLike)
  const storedMsisdn =
    normalizeToBrazilPhoneDigitsForUrl(ndPhone) ??
    digitSlice.find((d) => normalizeDigits(d).length >= 12 && normalizeDigits(d).startsWith('55')) ??
    null
  if (storedMsisdn) {
    for (const contactId of memoryTargets) {
      await prisma.whatsAppCustomerMemory
        .updateMany({ where: { tenantId, contactId }, data: { phone: storedMsisdn } })
        .catch(() => null)
    }
  }

  const linkVal = orderSourceWhatsAppLinkValue(baseContactId) || orderSourceWhatsAppLinkValue(phoneLike)
  if (linkVal) {
    await prisma.order
      .updateMany({
        where: { id, tenantId },
        data: { sourceWhatsAppContactId: linkVal },
      })
      .catch(() => null)
  }
  /** Liga o pedido a todas as threads do mesmo telefone (JID, só dígitos, @lid, etc.). */
  for (const cid of memoryTargets) {
    await linkLastOrderToWhatsAppSession(tenantId, cid, id, phoneLike).catch(() => null)
  }
}

export async function revokeIntegrationOutboundPending(
  tenantId: string,
  phoneLike: string,
  text: string
): Promise<void> {
  const h = hashIntegrationOutboundBody(text)
  const contactId = await resolveMemoryContactId(tenantId, phoneLike)
  await mergeWaMemoryPrefs(tenantId, contactId, (p) => {
    const raw = p[PREF_INTEGRATION_OUT]
    const list = cleanOutList(Array.isArray(raw) ? (raw as OutEntry[]) : []).filter((x) => x.h !== h)
    return { ...p, [PREF_INTEGRATION_OUT]: list }
  })
}

async function hasRecentStoredOutDuplicate(
  tenantId: string,
  contactId: string,
  normalizedBody: string,
  windowMs: number
): Promise<boolean> {
  if (!normalizedBody) return false
  const key = await resolveMemoryContactId(tenantId, contactId)
  const variants = [...new Set([contactId, key].filter(Boolean))]
  const since = new Date(Date.now() - windowMs)

  for (const v of variants) {
    const conv = await prisma.whatsAppConversation.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: v } },
      select: { id: true },
    })
    if (!conv) continue

    const recent = await prisma.whatsAppMessage.findMany({
      where: {
        tenantId,
        conversationId: conv.id,
        direction: 'OUT',
        createdAt: { gte: since },
      },
      take: 20,
      orderBy: { createdAt: 'desc' },
      select: { body: true },
    })
    if (recent.some((r) => normalizeOutboundBody(r.body) === normalizedBody)) return true
  }
  return false
}

/**
 * Eco `fromMe` com o mesmo texto de um envio recente pela integração → não tratar como humano.
 */
export async function wasLikelySentByIntegration(
  tenantId: string,
  contactIdFromWebhook: string,
  text: string
): Promise<boolean> {
  const normalized = normalizeOutboundBody(text)
  if (!normalized) return false

  const h = hashIntegrationOutboundBody(text)
  const memoryKey = await resolveMemoryContactId(tenantId, contactIdFromWebhook)
  const row = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId: memoryKey } },
    select: { preferences: true },
  })
  const prefs = parsePrefs(row?.preferences)
  const raw = prefs[PREF_INTEGRATION_OUT]
  const list = cleanOutList(Array.isArray(raw) ? (raw as OutEntry[]) : [])
  const now = Date.now()
  for (const x of list) {
    if (x.h !== h) continue
    const t = new Date(x.at).getTime()
    if (Number.isFinite(t) && now - t <= 4 * 60 * 1000) return true
  }

  return hasRecentStoredOutDuplicate(tenantId, contactIdFromWebhook, normalized, 120_000)
}
