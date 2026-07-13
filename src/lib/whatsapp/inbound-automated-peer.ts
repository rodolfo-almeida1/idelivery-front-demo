/**
 * Evita loop bot↔bot: outro assistente (iDelivery ou não), mensagem automática típica,
 * ou rajada de textos com o mesmo “cheiro” de bot.
 */
import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma/client'
import { expandContactIdsForWelcomeDetection } from '@/lib/whatsapp/first-contact-welcome'

/** ISO 8601 — enquanto válido no futuro, suprimimos respostas automáticas para este contato. */
export const WA_PREF_BOT_PEER_SILENCE_UNTIL = '_waBotPeerSilenceUntil'

const BOT_PEER_SILENCE_MS = 6 * 60 * 60 * 1000

const RAPID_AUTOMATED_WINDOW_MS = 120_000
/** IN anteriores na janela com marcadores de bot; com a mensagem atual vira rajada. */
const RAPID_AUTOMATED_IN_THRESHOLD = 2

function parsePrefs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

/** Só o começo da mensagem: pedidos humanos costumam citar a loja mais adiante. */
function mentionsOurTenant(text: string, tenantSlug: string, tenantName: string, maxChars = 520): boolean {
  const low = String(text || '').slice(0, maxChars).toLowerCase()
  const normSlug = tenantSlug.trim().toLowerCase()
  const slugAsWords = normSlug.replace(/-/g, ' ')
  const nameLow = tenantName.trim().toLowerCase()
  if (normSlug.length >= 4 && low.includes(normSlug)) return true
  if (slugAsWords.length >= 4 && low.includes(slugAsWords)) return true
  if (nameLow.length >= 4 && low.includes(nameLow.slice(0, Math.min(nameLow.length, 48)))) return true
  return false
}

function menuSlugMentionsOtherTenant(message: string, tenantSlug: string): boolean {
  const norm = tenantSlug.trim().toLowerCase()
  if (!norm) return false
  const re = /menu\.idelivery\.app\/([a-z0-9-]+)/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(message)) !== null) {
    if (m[1].toLowerCase() !== norm) return true
  }
  return false
}

/**
 * Padrões comuns de chatbot / WhatsApp Business fora do iDelivery.
 * Exige combinações (não basta uma saudação) para reduzir falso positivo.
 */
export function looksLikeGenericAutomatedMessage(
  message: string,
  tenantSlug: string,
  tenantName: string
): boolean {
  const m = String(message || '').trim()
  if (m.length < 22 || m.length > 4000) return false
  if (mentionsOurTenant(m, tenantSlug, tenantName)) return false

  if (/\b(mensagem|resposta|notifica(c|ç)(a|ã)o)\s+autom[aá]t/i.test(m)) return true
  if (/\batendimento\s+autom[aá]t/i.test(m)) return true
  if (/\benviad[ao]\s+automaticamente\b/i.test(m)) return true
  if (/\bsem\s+interven(c|ç)(a|ã)o\s+humana\b/i.test(m)) return true

  const hasHelpOffer =
    /como\s+posso(\s+te)?\s+ajudar/i.test(m) ||
    /em\s+que\s+posso(\s+te)?\s+ajudar/i.test(m) ||
    /posso\s+ajudar\s+voc/i.test(m) ||
    /estou\s+aqui\s+para\s+(te\s+)?ajudar/i.test(m)

  const hasBotIntro =
    /sou\s+(o\s+|a\s+)?assistente\s+(virtual|digital)\b/i.test(m) ||
    /sou\s+um\s+assistente\b/i.test(m) ||
    /\bassistente\s+virtual\b/i.test(m) ||
    /\bchatbot\b/i.test(m) ||
    /\bbot\s+de\s+atendimento\b/i.test(m) ||
    /\bin[ií]cio\s+do\s+atendimento\b/i.test(m)

  if (hasBotIntro && hasHelpOffer) return true

  if (
    /(seja\s+bem[\- ]?vindo|bem[\- ]?vindo)\b/i.test(m) &&
    /(digite|pressione|escolha|clique).{0,40}(op(c|ç)(a|ã)o|menu|n[uú]mero)/i.test(m)
  ) {
    return true
  }

  if (/(ol[aá]|oi)![\s\S]{0,120}(eu\s+sou|sou\s+a)\b/i.test(m) && hasHelpOffer) return true

  return false
}

/**
 * Texto típico de outro tenant iDelivery ou eco de cardápio de outra loja.
 */
export function looksLikeIdeliveryPeerMessage(message: string, tenantSlug: string, tenantName: string): boolean {
  const m = String(message || '').trim()
  if (m.length < 24) return false

  if (menuSlugMentionsOtherTenant(m, tenantSlug)) return true

  const legacyIntro = /sou o assistente digital da\b/i.test(m)
  const namedIntro = /\bsou\s+[^,.\n!]{1,40},\s*d[ao]\s+/i.test(m)
  const assistente = legacyIntro || namedIntro
  const cardapioFotos = /card[aá]pio com fotos?:/i.test(m)

  if (assistente && cardapioFotos) return true

  if (!assistente) return false

  const tail = legacyIntro
    ? m.split(/sou o assistente digital da\b/i)[1] || ''
    : m.split(/\bsou\s+[^,.\n!]{1,40},\s*d[ao]\s+/i)[1] || ''
  const firstChunk = tail.split(/[\n.!?]/)[0]?.trim().toLowerCase() || ''
  const normSlug = tenantSlug.trim().toLowerCase()
  const slugAsWords = normSlug.replace(/-/g, ' ')
  const nameLow = tenantName.trim().toLowerCase()

  const mentionsUs =
    (normSlug.length >= 4 && firstChunk.includes(normSlug)) ||
    (slugAsWords.length >= 4 && firstChunk.includes(slugAsWords)) ||
    (nameLow.length >= 4 && firstChunk.includes(nameLow.slice(0, Math.min(nameLow.length, 48))))

  return !mentionsUs
}

/** iDelivery ou automação genérica — uso no webhook e em testes. */
export function looksLikeAutomatedPeerMessage(
  message: string,
  tenantSlug: string,
  tenantName: string
): boolean {
  return (
    looksLikeIdeliveryPeerMessage(message, tenantSlug, tenantName) ||
    looksLikeGenericAutomatedMessage(message, tenantSlug, tenantName)
  )
}

export function isBotPeerSilenceActive(preferences: unknown, now = Date.now()): boolean {
  const p = parsePrefs(preferences)
  const raw = p[WA_PREF_BOT_PEER_SILENCE_UNTIL]
  if (typeof raw !== 'string' || !raw.trim()) return false
  const t = Date.parse(raw)
  if (Number.isNaN(t)) return false
  return t > now
}

export async function setBotPeerSilenceForContacts(
  tenantId: string,
  contactIds: string[],
  silenceMs = BOT_PEER_SILENCE_MS
): Promise<void> {
  const untilIso = new Date(Date.now() + silenceMs).toISOString()
  const uniq = [...new Set(contactIds.filter(Boolean))].slice(0, 80)
  for (const contactId of uniq) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId } },
      select: { preferences: true },
    })
    const base = parsePrefs(row?.preferences)
    const next = { ...base, [WA_PREF_BOT_PEER_SILENCE_UNTIL]: untilIso }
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

/** Marcadores para contagem no banco e checagem frouxa na mensagem atual (rajada). */
const AUTOMATED_IN_SUBSTRINGS = [
  'sou o assistente digital',
  'assistente virtual',
  'assistente digital da',
  'mensagem automática',
  'mensagem automatica',
  'atendimento automático',
  'atendimento automatico',
  'como posso te ajudar',
  'em que posso ajudar',
  'chatbot',
  'sem intervenção humana',
  'enviado automaticamente',
] as const

const AUTOMATED_IN_OR_CLAUSE = AUTOMATED_IN_SUBSTRINGS.map((s) => ({
  body: { contains: s },
})) as { body: { contains: string } }[]

function bodyMatchesAutomatedSubstringHint(message: string): boolean {
  const low = message.toLowerCase()
  return AUTOMATED_IN_SUBSTRINGS.some((s) => low.includes(s))
}

export type AutomatedPeerSuppression = {
  suppress: boolean
  reason?:
    | 'bot_peer_silence_active'
    | 'peer_message_pattern'
    | 'generic_automated_pattern'
    | 'rapid_automated_inbound_burst'
}

/**
 * Decide se o inbound deve ser ignorado para fins de resposta automática (boas-vindas + IA).
 */
export async function evaluateInboundAutomatedPeerSuppression(params: {
  tenantId: string
  contactId: string
  message: string
  tenantSlug: string
  tenantName: string
}): Promise<AutomatedPeerSuppression> {
  const { tenantId, contactId, message, tenantSlug, tenantName } = params
  const expanded = await expandContactIdsForWelcomeDetection(tenantId, contactId)
  const memRows = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId, contactId: { in: expanded } },
    select: { preferences: true },
  })
  for (const row of memRows) {
    if (isBotPeerSilenceActive(row.preferences)) {
      return { suppress: true, reason: 'bot_peer_silence_active' }
    }
  }

  const ideliveryPeer = looksLikeIdeliveryPeerMessage(message, tenantSlug, tenantName)
  const genericPeer = looksLikeGenericAutomatedMessage(message, tenantSlug, tenantName)

  if (ideliveryPeer) {
    await setBotPeerSilenceForContacts(tenantId, expanded)
    return { suppress: true, reason: 'peer_message_pattern' }
  }
  if (genericPeer) {
    await setBotPeerSilenceForContacts(tenantId, expanded)
    return { suppress: true, reason: 'generic_automated_pattern' }
  }

  const since = new Date(Date.now() - RAPID_AUTOMATED_WINDOW_MS)
  const automatedBurst = await prisma.whatsAppMessage.count({
    where: {
      tenantId,
      direction: 'IN',
      createdAt: { gte: since },
      conversation: { contactId: { in: expanded } },
      OR: AUTOMATED_IN_OR_CLAUSE,
    },
  })

  const currentMatchesLoose = bodyMatchesAutomatedSubstringHint(message)

  if (automatedBurst >= RAPID_AUTOMATED_IN_THRESHOLD && currentMatchesLoose) {
    await setBotPeerSilenceForContacts(tenantId, expanded)
    return { suppress: true, reason: 'rapid_automated_inbound_burst' }
  }
  if (automatedBurst >= RAPID_AUTOMATED_IN_THRESHOLD + 1) {
    await setBotPeerSilenceForContacts(tenantId, expanded)
    return { suppress: true, reason: 'rapid_automated_inbound_burst' }
  }

  return { suppress: false }
}
