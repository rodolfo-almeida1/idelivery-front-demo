import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  buildBrazilOrderPhoneDigitVariants,
  getBrazilPhoneDigitsForPublicUrl,
  normalizeDigits,
  orderSourceWhatsAppLinkValue,
} from '@/lib/utils/brazil-phone'
import { resolveMemoryContactId } from '@/lib/whatsapp/resolve-conversation-contact'

const SESSION_ORDER_MAX_AGE_MS = 96 * 60 * 60 * 1000

function addDigitVariantsToSet(target: Set<string>, raw: string | undefined) {
  const s = String(raw || '').trim()
  if (!s) return
  const fragment = s.includes('@') ? s.split('@')[0]! : s
  for (const p of buildBrazilOrderPhoneDigitVariants(fragment)) target.add(p)
}

/**
 * Conversas do tenant cujo telefone (coluna ou parte numérica do JID antes do @) bate com as variantes.
 * Fecha o buraco em que outbound grava só em `5511…` e o webhook usa `5511…@s.whatsapp.net`, ou `contactPhone` veio vazio.
 */
export async function findConversationContactIdsByDigitVariants(
  tenantId: string,
  digitVariants: string[]
): Promise<string[]> {
  const normalized = [
    ...new Set(
      digitVariants
        .map((d) => normalizeDigits(String(d || '')))
        .filter((d) => d.length >= 8 && d.length <= 15)
    ),
  ].slice(0, 40)
  if (!normalized.length) return []

  const rows = await prisma.$queryRaw<{ contactId: string }[]>`
    SELECT DISTINCT "contactId"
    FROM "whatsapp_conversations"
    WHERE "tenantId" = ${tenantId}
    AND (
      "contactPhone" IN (${Prisma.join(normalized.map((n) => Prisma.sql`${n}`))})
      OR REGEXP_REPLACE(SPLIT_PART("contactId", '@', 1), '[^0-9]', '', 'g') IN (${Prisma.join(
        normalized.map((n) => Prisma.sql`${n}`)
      )})
    )
  `
  return rows.map((r) => r.contactId).filter(Boolean)
}

function phoneLikeHintFromContactSeeds(seeds: string[]): string | undefined {
  for (const s of seeds) {
    const ms = getBrazilPhoneDigitsForPublicUrl(s)
    if (ms) return ms
  }
  for (const s of seeds) {
    const local = String(s || '').split('@')[0] || ''
    const vars = buildBrazilOrderPhoneDigitVariants(local)
    const ten = vars.find((v) => {
      const d = normalizeDigits(v)
      return d.length >= 10 && d.length <= 13
    })
    if (ten) return ten
  }
  return undefined
}

/**
 * Reúne todos os `contactId` de conversas do mesmo cliente (JID vs só dígitos, outbound vs inbound).
 * Sem isso o pedido fica vinculado à sessão 5581… e a IA consulta 5581…@s.whatsapp.net.
 */
/** Valores possíveis para casar `Order.sourceWhatsAppContactId` com este chat (JID, 55…, variantes). */
export async function buildOrderWhatsAppMatchValues(
  tenantId: string,
  contactId: string,
  phoneHint?: string
): Promise<string[]> {
  const set = new Set<string>()
  const add = (s: string | undefined) => {
    if (!s?.trim()) return
    const t = s.trim()
    const canonical = orderSourceWhatsAppLinkValue(t)
    if (canonical) set.add(canonical)
    const frag = t.includes('@') ? t.split('@')[0]! : t
    for (const x of buildBrazilOrderPhoneDigitVariants(frag)) set.add(x)
  }
  add(contactId)
  if (phoneHint) add(phoneHint)
  for (const k of await getAllWhatsAppContactKeysForCustomer(tenantId, contactId, phoneHint)) {
    add(k)
  }
  return [...set].filter(Boolean).slice(0, 80)
}

/**
 * Quando o cliente usa @lid no inbound mas já existe conversa @c.us / @s.whatsapp.net com o mesmo
 * nome exibido (push name), o WhatsApp trata como a mesma pessoa com dois IDs — unifica as chaves.
 */
async function findRealJidContactsBySharedDisplayName(
  tenantId: string,
  lidContactId: string
): Promise<string[]> {
  if (!String(lidContactId).toLowerCase().includes('@lid')) return []
  const conv = await prisma.whatsAppConversation.findUnique({
    where: { tenantId_contactId: { tenantId, contactId: lidContactId } },
    select: { contactName: true },
  })
  const rawName = String(conv?.contactName || '').trim()
  if (rawName.length < 2) return []
  const normalized = rawName.toLowerCase()
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

  const rows = await prisma.$queryRaw<{ contactId: string }[]>`
    SELECT c."contactId"
    FROM whatsapp_conversations c
    WHERE c."tenantId" = ${tenantId}
    AND c."contactId" <> ${lidContactId}
    AND c."contactId" NOT ILIKE '%@lid'
    AND c."lastMessageAt" >= ${since}
    AND LENGTH(TRIM(COALESCE(c."contactName", ''))) >= 2
    AND LOWER(TRIM(c."contactName")) = ${normalized}
    AND LENGTH(REGEXP_REPLACE(COALESCE(c."contactPhone", ''), '[^0-9]', '', 'g')) >= 10
    AND LENGTH(REGEXP_REPLACE(COALESCE(c."contactPhone", ''), '[^0-9]', '', 'g')) <= 15
    ORDER BY c."lastMessageAt" DESC
    LIMIT 8
  `
  return rows.map((r) => r.contactId).filter(Boolean)
}

/** Todas as chaves de contato (sessão/memória) alinhadas ao mesmo cliente no WhatsApp. */
export async function getAllWhatsAppContactKeysForCustomer(
  tenantId: string,
  contactId: string,
  phoneHint?: string
): Promise<string[]> {
  const merged = await mergeContactVariants(tenantId, contactId)
  let keys = await expandContactKeysViaConversations(tenantId, merged, phoneHint)
  if (String(contactId).toLowerCase().includes('@lid')) {
    const nameExtras = await findRealJidContactsBySharedDisplayName(tenantId, contactId)
    if (nameExtras.length) {
      keys = await expandContactKeysViaConversations(
        tenantId,
        [...new Set([...keys, ...nameExtras])],
        phoneHint
      )
    }
  }
  return [...new Set(keys)].filter(Boolean)
}

async function expandContactKeysViaConversations(
  tenantId: string,
  seedContactIds: string[],
  phoneLike?: string
): Promise<string[]> {
  const keys = new Set<string>()
  for (const s of seedContactIds) {
    for (const v of buildSessionContactVariants(s)) keys.add(v)
  }
  const phonesToQuery = new Set<string>()
  addDigitVariantsToSet(phonesToQuery, phoneLike)
  for (const k of keys) {
    addDigitVariantsToSet(phonesToQuery, k)
    const ms = getBrazilPhoneDigitsForPublicUrl(k)
    if (ms) addDigitVariantsToSet(phonesToQuery, ms)
  }
  const or: Prisma.WhatsAppConversationWhereInput[] = [{ contactId: { in: [...keys] } }]
  if (phonesToQuery.size) {
    or.push({ contactPhone: { in: [...phonesToQuery] } })
  }
  const convs = await prisma.whatsAppConversation.findMany({
    where: { tenantId, OR: or },
    select: { contactId: true },
  })
  for (const c of convs) {
    for (const v of buildSessionContactVariants(c.contactId)) keys.add(v)
  }

  const toMatch = [...phonesToQuery]
    .map((p) => normalizeDigits(p))
    .filter((d) => d.length >= 8 && d.length <= 15)
    .slice(0, 40)
  if (toMatch.length) {
    const extraContactIds = await findConversationContactIdsByDigitVariants(tenantId, toMatch)
    for (const cid of extraContactIds) {
      keys.add(cid)
      for (const v of buildSessionContactVariants(cid)) keys.add(v)
    }
  }

  return [...keys].filter(Boolean)
}

/** Variantes de contactId (JID completo, só dígitos, 55…) para alinhar sessão quando o provedor muda sufixo. */
export function buildSessionContactVariants(contactId: string): string[] {
  const out = new Set<string>()
  const c = String(contactId || '').trim()
  if (c) out.add(c)
  const beforeAt = c.includes('@') ? c.split('@')[0]! : c
  let digits = beforeAt.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length >= 10) {
    out.add(digits)
    if (!digits.startsWith('55')) out.add(`55${digits}`)
  }
  return [...out]
}

async function mergeContactVariants(tenantId: string, contactId: string): Promise<string[]> {
  const resolved = await resolveMemoryContactId(tenantId, contactId)
  const set = new Set<string>([
    ...buildSessionContactVariants(contactId),
    ...buildSessionContactVariants(resolved),
  ])
  return [...set].filter(Boolean)
}

/**
 * Grava o último pedido em todas as variantes de contactId + upsert onde ainda não há sessão
 * (updateMany sozinho falhava quando o cliente ainda não tinha linha em whatsapp_ai_sessions).
 */
export async function linkLastOrderToWhatsAppSession(
  tenantId: string,
  contactId: string,
  orderId: string,
  phoneLike?: string
): Promise<void> {
  const id = String(orderId || '').trim()
  if (!id || !tenantId || !String(contactId || '').trim()) return
  const merged = await mergeContactVariants(tenantId, contactId)
  const variants = await expandContactKeysViaConversations(tenantId, merged, phoneLike)
  if (!variants.length) return
  const now = new Date()
  for (const cid of variants) {
    await prisma.whatsAppAiSession.upsert({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      create: {
        tenantId,
        contactId: cid,
        lastReferencedOrderId: id,
        lastReferencedOrderAt: now,
      },
      update: {
        lastReferencedOrderId: id,
        lastReferencedOrderAt: now,
      },
    })
  }
}

export async function tryLoadOrderFromWhatsAppSession<S extends Prisma.OrderSelect>(
  tenantId: string,
  contactId: string,
  orderSelect: S,
  maxAgeMs = SESSION_ORDER_MAX_AGE_MS
): Promise<Prisma.OrderGetPayload<{ select: S }> | null> {
  const merged = await mergeContactVariants(tenantId, contactId)
  const phoneHint = phoneLikeHintFromContactSeeds(merged)
  const variants = await expandContactKeysViaConversations(tenantId, merged, phoneHint)
  if (!variants.length) return null

  const sess = await prisma.whatsAppAiSession.findFirst({
    where: {
      tenantId,
      contactId: { in: variants },
      lastReferencedOrderId: { not: null },
    },
    orderBy: { lastReferencedOrderAt: 'desc' },
    select: { lastReferencedOrderId: true, lastReferencedOrderAt: true },
  })

  if (!sess?.lastReferencedOrderId) return null
  if (sess.lastReferencedOrderAt) {
    const age = Date.now() - sess.lastReferencedOrderAt.getTime()
    if (!Number.isFinite(age) || age > maxAgeMs) return null
  }

  return prisma.order.findFirst({
    where: {
      id: sess.lastReferencedOrderId,
      tenantId,
      status: { not: 'CANCELLED' },
    },
    select: orderSelect,
  })
}

/**
 * ID do pedido ligado em whatsapp_ai_sessions para qualquer variante de contactId, sem cortar por idade.
 * Complementa tryLoadOrderFromWhatsAppSession quando só o limite de tempo impedia achar o vínculo.
 */
export async function findLatestOrderIdLinkedToWhatsAppSession(
  tenantId: string,
  contactId: string,
  phoneHint?: string
): Promise<string | null> {
  const merged = await mergeContactVariants(tenantId, contactId)
  const hint = phoneHint?.trim() || phoneLikeHintFromContactSeeds(merged)
  const variants = await expandContactKeysViaConversations(tenantId, merged, hint)
  const keys = [...new Set(variants)].filter(Boolean).slice(0, 80)
  if (!keys.length) return null

  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT o.id
    FROM orders o
    INNER JOIN whatsapp_ai_sessions s ON s.last_referenced_order_id = o.id
    WHERE s.tenant_id = ${tenantId}
    AND s.contact_id IN (${Prisma.join(keys.map((k) => Prisma.sql`${k}`))})
    AND o.status != 'CANCELLED'
    ORDER BY s.last_referenced_order_at DESC NULLS LAST
    LIMIT 1
  `
  return rows[0]?.id ?? null
}
