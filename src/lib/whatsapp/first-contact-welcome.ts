/**
 * Pacote de boas-vindas (saudação + link do cardápio): pode repetir após o cooldown,
 * para não ficar reenviando saudação + cardápio a cada mensagem em poucos minutos.
 *
 * Cooldown: 3 horas desde a última saudação+menu proativos (pref ou OUT recente com o mesmo padrão).
 *
 * Expansão de contactId: getAllWhatsAppContactKeysForCustomer + conversas com mesmo telefone em dígitos.
 */
import { randomUUID } from 'crypto'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  buildBrazilOrderPhoneDigitVariants,
  normalizeDigits,
} from '@/lib/utils/brazil-phone'
import {
  findConversationContactIdsByDigitVariants,
  getAllWhatsAppContactKeysForCustomer,
} from '@/lib/whatsapp/session-order-link'

/** @deprecated Preferir WA_PREF_LAST_PROACTIVE_WELCOME_MENU_AT; mantido por compat com prefs antigas. */
export const WA_PREF_WELCOME_BUNDLE_DAY = '_waWelcomeBundleSentDate'

/** ISO 8601 — última vez que enviamos saudação + cardápio de forma proativa. */
export const WA_PREF_LAST_PROACTIVE_WELCOME_MENU_AT = '_waLastProactiveWelcomeMenuAt'

export const PROACTIVE_WELCOME_MENU_COOLDOWN_MS = 3 * 60 * 60 * 1000

/** Janela curta (instabilidade da IA é minutos): pedido feito pelo cardápio digital gravado na memória. */
const RECENT_CHECKOUT_CARDAPIO_WINDOW_MS = 20 * 60 * 1000

/** OUT recentes que contam como “já mandamos boas-vindas + cardápio” (não inclui só status de pedido). */
const PROACTIVE_WELCOME_OUT_MARKERS: Prisma.WhatsAppMessageWhereInput[] = [
  { body: { contains: 'Sou o assistente digital da' } },
  {
    AND: [{ body: { contains: 'Sou ' } }, { body: { contains: ', da ' } }],
  },
  {
    AND: [{ body: { contains: 'Sou ' } }, { body: { contains: ', do ' } }],
  },
  { body: { contains: 'Cardápio com fotos:' } },
  { body: { contains: 'Cardápio digital:' } },
  { body: { contains: 'menu.idelivery.app' } },
]

function parsePrefs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

function lastProactiveWelcomeMenuAtFromPrefsMs(preferences: unknown): number | null {
  const p = parsePrefs(preferences)
  const raw = p[WA_PREF_LAST_PROACTIVE_WELCOME_MENU_AT]
  if (typeof raw !== 'string' || !raw.trim()) return null
  const t = Date.parse(raw)
  return Number.isNaN(t) ? null : t
}

async function hasProactiveWelcomeOutWithinCooldown(
  tenantId: string,
  expandedContactIds: string[],
  now: number
): Promise<boolean> {
  if (!expandedContactIds.length) return false
  const since = new Date(now - PROACTIVE_WELCOME_MENU_COOLDOWN_MS)
  const row = await prisma.whatsAppMessage.findFirst({
    where: {
      tenantId,
      direction: 'OUT',
      createdAt: { gte: since },
      conversation: { contactId: { in: expandedContactIds } },
      OR: [...PROACTIVE_WELCOME_OUT_MARKERS],
    },
    select: { id: true },
  })
  return Boolean(row)
}

/**
 * Pedido feito pelo **cardápio digital (checkout)** nos últimos minutos — `pastOrders` com `source: 'checkout'`
 * (gravado em `mergeCheckoutOrderIntoWhatsAppMemory`). Não bloqueia por pedido só no WhatsApp ou por `lastOrderAt` genérico.
 */
export async function hasRecentMenuOrLinkedOrderContext(
  tenantId: string,
  _primaryContactId: string,
  expandedContactIds: string[],
  now = Date.now()
): Promise<boolean> {
  const since = new Date(now - RECENT_CHECKOUT_CARDAPIO_WINDOW_MS)
  const ids = [...new Set(expandedContactIds.filter(Boolean))].slice(0, 40)
  if (!ids.length) return false

  const memories = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId, contactId: { in: ids } },
    select: { pastOrders: true },
  })
  for (const m of memories) {
    const past = Array.isArray(m.pastOrders) ? (m.pastOrders as Array<{ date?: string; source?: string }>) : []
    for (const p of past) {
      if (String(p?.source || '').toLowerCase() !== 'checkout') continue
      const t = p?.date ? Date.parse(String(p.date)) : NaN
      if (!Number.isNaN(t) && t >= since.getTime()) return true
    }
  }

  return false
}

/**
 * Dentro da janela de 3 h após última saudação+menu proativos — não reenviar pacote nem saudação com link.
 * Pedido explícito de “cardápio” é tratado à parte no aiHandler.
 */
export async function isProactiveWelcomeMenuInCooldown(
  tenantId: string,
  primaryContactId: string,
  expandedContactIds: string[],
  now = Date.now()
): Promise<boolean> {
  if (!expandedContactIds.length) return false

  const rows = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId, contactId: { in: expandedContactIds } },
    select: { preferences: true },
  })
  let latestPref: number | null = null
  for (const row of rows) {
    const t = lastProactiveWelcomeMenuAtFromPrefsMs(row.preferences)
    if (t != null && (latestPref == null || t > latestPref)) latestPref = t
  }
  if (latestPref != null && now - latestPref < PROACTIVE_WELCOME_MENU_COOLDOWN_MS) {
    return true
  }

  if (await hasProactiveWelcomeOutWithinCooldown(tenantId, expandedContactIds, now)) {
    return true
  }

  if (await hasRecentMenuOrLinkedOrderContext(tenantId, primaryContactId, expandedContactIds, now)) {
    return true
  }

  return false
}

export function getSaoPauloCalendarDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const y = parts.find((p) => p.type === 'year')?.value || '1970'
  const m = parts.find((p) => p.type === 'month')?.value || '01'
  const d = parts.find((p) => p.type === 'day')?.value || '01'
  return `${y}-${m}-${d}`
}

/**
 * Junta contactIds da mesma linha (JID, @lid, só dígitos) para contagens não zerarem ao trocar de thread.
 */
export async function expandContactIdsForWelcomeDetection(
  tenantId: string,
  contactId: string
): Promise<string[]> {
  const keys = new Set<string>()
  const c = String(contactId || '').trim()
  if (c) keys.add(c)
  try {
    const merged = await getAllWhatsAppContactKeysForCustomer(tenantId, contactId)
    merged.forEach((k) => keys.add(k))
  } catch {
    /* ignore */
  }
  const local = c.includes('@') ? c.split('@')[0]! : c
  const variants = buildBrazilOrderPhoneDigitVariants(local).slice(0, 40)
  if (variants.length) {
    try {
      const extra = await findConversationContactIdsByDigitVariants(tenantId, variants)
      extra.forEach((id) => keys.add(id))
    } catch {
      /* ignore */
    }
  }
  const nd = normalizeDigits(local)
  if (nd.length >= 8 && nd.length <= 15) {
    try {
      const extra2 = await findConversationContactIdsByDigitVariants(tenantId, [nd])
      extra2.forEach((id) => keys.add(id))
    } catch {
      /* ignore */
    }
  }
  return [...keys].filter(Boolean).slice(0, 80)
}

/**
 * Envia o pacote de boas-vindas do webhook somente se não estivermos no cooldown de 3 h.
 * `dayRange` mantido na assinatura por compatibilidade com a rota; não restringe mais “por dia”.
 */
export async function shouldOfferFirstContactWelcomeBundle(params: {
  tenantId: string
  contactId: string
  dayRange: { start: Date; end: Date }
}): Promise<{ shouldOffer: boolean; expandedContactIds: string[] }> {
  const { tenantId, contactId } = params
  const expandedContactIds = await expandContactIdsForWelcomeDetection(tenantId, contactId)

  if (await isProactiveWelcomeMenuInCooldown(tenantId, contactId, expandedContactIds)) {
    return { shouldOffer: false, expandedContactIds }
  }

  return { shouldOffer: true, expandedContactIds }
}

/** Marca envio de saudação + cardápio proativos (inicia cooldown de 3 h). */
export async function persistWelcomeBundleSentForToday(
  tenantId: string,
  contactIds: string[],
  _dateStr?: string
): Promise<void> {
  const uniq = [...new Set(contactIds.filter(Boolean))].slice(0, 80)
  const at = new Date().toISOString()
  for (const contactId of uniq) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId } },
      select: { preferences: true },
    })
    const base = parsePrefs(row?.preferences)
    const next = {
      ...base,
      [WA_PREF_LAST_PROACTIVE_WELCOME_MENU_AT]: at,
      [WA_PREF_WELCOME_BUNDLE_DAY]: getSaoPauloCalendarDateString(),
    }
    await prisma.whatsAppCustomerMemory
      .upsert({
        where: { tenantId_contactId: { tenantId, contactId } },
        create: {
          id: randomUUID(),
          tenantId,
          contactId,
          preferences: next as object,
        },
        update: { preferences: next as object },
      })
      .catch(() => null)
  }
}
