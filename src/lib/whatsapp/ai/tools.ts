import { randomUUID } from 'crypto'
import { prisma } from '@/lib/prisma/client'
import { DOMAINS } from '@/lib/constants/domains'
import {
  appendWaQueryParamToUrl,
  appendWaQueryParamWithDigits,
  buildBrazilOrderPhoneDigitVariants,
  getBrazilPhoneDigitsForPublicUrl,
  normalizeDigits,
  normalizeToBrazilPhoneDigitsForUrl,
} from '@/lib/utils/brazil-phone'
import { fetchLastRealOrderForContact } from '@/lib/whatsapp/last-order-context'
import { getLastNotifiedOrderIdFromPreferences } from '@/lib/whatsapp/integration-outbound-dedup'
import {
  buildOrderWhatsAppMatchValues,
  findConversationContactIdsByDigitVariants,
  findLatestOrderIdLinkedToWhatsAppSession,
  getAllWhatsAppContactKeysForCustomer,
  tryLoadOrderFromWhatsAppSession,
} from '@/lib/whatsapp/session-order-link'
import { resolveMemoryContactId } from '@/lib/whatsapp/resolve-conversation-contact'
import {
  classifyWhatsAppContactId,
  redactWhatsAppContactIdForLog,
} from '@/lib/whatsapp/contact-id-kind'
import { getAvailabilityStatus } from '@/lib/menu/availability'
import { resolveDeliveryFee, formatFreeDeliveryPromoLabel } from '@/lib/delivery/resolve-delivery-fee'
import { getCustomerLoyaltyWallet } from '@/lib/menu/customer-loyalty-wallet'
import { Prisma, WhatsAppAiCartStatus } from '@prisma/client'

type ToolContext = {
  tenantId: string
  tenantSlug: string
  contactId: string
  sessionId: string
  currentUserMessage?: string
  lastOutboundMessage?: string
}

type CartItemInput = {
  productId?: string
  productName?: string
  quantity?: number
  notes?: string
}

type ResolvedProduct = {
  id: string
  name: string
  price: number
  isBuildYourOwn: boolean
  categoryName?: string | null
  buildYourOwnRecheiosLabel?: string | null
  buildYourOwnMaxRecheiosIncluded?: number | null
  buildYourOwnPricePerExtraRecheio?: number | null
  inferredNotes?: string | null
  buildYourOwnMaxExtrasIncluded?: number | null
  buildYourOwnPricePerExtraAdicional?: number | null
  buildYourOwnCustomGroups?: unknown
  inferredExtras?: Array<{
    id: string
    name: string
    price: number
    kind?: string | null
    groupKey?: string | null
    chargeEvenIfIncluded?: boolean
  }>
  /** Ambiguous chunks that need clarification before cart addition */
  ambiguousExtras?: Array<{ chunk: string; candidates: Array<{ id: string; name: string }> }>
  /** Um único extra possível para chunk genérico ("carne" → Carne Moída) — pedir confirmação antes */
  singleGenericConfirm?: { chunk: string; extraName: string; extraId: string }
}

const CHECKOUT_TOKEN_TTL_HOURS = 12
const SIMPLE_YES_REGEX = /^(sim|isso|isso mesmo|ok|certo|perfeito|pode ser|pode seguir|segue|fechado)[.!]?$/i

function normalizeText(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Tokens muito genéricos para cruzar nome de produto/extra com a pergunta do cliente. */
const CATALOG_QUERY_STOP_TOKENS = new Set([
  'de',
  'da',
  'do',
  'dos',
  'das',
  'dum',
  'num',
  'numa',
  'no',
  'na',
  'nos',
  'nas',
  'um',
  'uma',
  'uns',
  'umas',
  'o',
  'a',
  'os',
  'as',
  'com',
  'sem',
  'pra',
  'para',
  'por',
  'pro',
  'e',
  'ou',
  'ao',
  'aos',
  'em',
  'que',
  'qual',
  'quais',
])

/** Correspondência do cardápio: frase inteira ou todos os tokens relevantes no nome. */
function matchesCatalogQuery(haystackNorm: string, queryNorm: string): boolean {
  const h = haystackNorm
  const q = queryNorm.trim()
  if (!q) return true
  if (h.includes(q)) return true
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2 && !CATALOG_QUERY_STOP_TOKENS.has(t))
  if (!tokens.length) return h.includes(q)
  if (tokens.length >= 2) return tokens.every((t) => h.includes(t))
  return h.includes(tokens[0]!)
}

/** Sinônimos para busca no cardápio (ex.: "refrigerante" → categoria bebidas, marcas). */
const CATALOG_TERM_ALIASES: Record<string, string[]> = {
  refrigerante: [
    'refrigerante',
    'refrigerantes',
    'refri',
    'bebida',
    'bebidas',
    'coca',
    'fanta',
    'guarana',
    'sprite',
    'pepsi',
    'lata',
    'cola',
  ],
  refrigerantes: ['refrigerante', 'refri', 'bebida', 'bebidas', 'coca', 'fanta', 'guarana', 'sprite', 'pepsi'],
  refri: ['refrigerante', 'refri', 'bebida', 'bebidas', 'coca', 'fanta', 'guarana', 'sprite', 'pepsi', 'lata'],
  bebida: ['bebida', 'bebidas', 'refrigerante', 'refri', 'suco', 'sucos', 'agua', 'coca', 'fanta', 'guarana', 'sprite', 'pepsi'],
  bebidas: ['bebida', 'bebidas', 'refrigerante', 'refri', 'suco', 'sucos', 'agua', 'coca', 'fanta', 'guarana', 'sprite', 'pepsi'],
  suco: ['suco', 'sucos', 'bebida', 'bebidas'],
  sucos: ['suco', 'sucos', 'bebida', 'bebidas'],
}

function expandCatalogQueryTerms(queryNorm: string): string[] {
  const q = queryNorm.trim()
  if (!q) return []
  const terms = new Set<string>([q])
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2 && !CATALOG_QUERY_STOP_TOKENS.has(t))
  for (const token of tokens) {
    terms.add(token)
    const aliases = CATALOG_TERM_ALIASES[token]
    if (aliases) aliases.forEach((a) => terms.add(a))
  }
  const wholeAliases = CATALOG_TERM_ALIASES[q]
  if (wholeAliases) wholeAliases.forEach((a) => terms.add(a))
  return [...terms]
}

function matchesCatalogQueryExpanded(haystackNorm: string, queryNorm: string): boolean {
  return expandCatalogQueryTerms(queryNorm).some((term) => matchesCatalogQuery(haystackNorm, term))
}

function isBeverageCatalogQuery(queryNorm: string): boolean {
  const q = queryNorm.trim()
  if (!q) return false
  if (/\b(refrigerante|refrigerantes|refri|bebidas?|sucos?|aguas?|água)\b/.test(q)) return true
  return expandCatalogQueryTerms(q).some((t) =>
    ['bebida', 'bebidas', 'refrigerante', 'refrigerantes', 'refri', 'suco', 'sucos'].includes(t)
  )
}

function productLooksLikeBeverage(productName: string, categoryName: string): boolean {
  const n = normalizeText(productName)
  const c = normalizeText(categoryName)
  return (
    /\b(bebida|bebidas|refrigerante|refrigerantes|sucos?|aguas?)\b/.test(c) ||
    /\b(coca|fanta|guarana|guaran[aá]|sprite|pepsi|refrigerante|refri|suco|agua|lata|cola)\b/.test(n)
  )
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3)
}

function uniqueBy<T>(items: T[], keyFn: (item: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const key = keyFn(item)
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function formatMinutesPtBr(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  if (hours > 0 && minutes > 0) return `${hours}h${minutes}min`
  if (hours > 0) return `${hours}h`
  return `${minutes} min`
}

/** Variantes de telefone para bater `order.customerPhone` (máscaras BR, 55, 9º dígito, etc.). */
function buildOrderLookupPhoneVariants(rawPhone: string): string[] {
  return buildBrazilOrderPhoneDigitVariants(rawPhone)
}

function extractPhoneDigitSequencesFromText(text: string | undefined): string[] {
  if (!text) return []
  const out = new Set<string>()
  const s = String(text)
  for (const m of s.matchAll(/\d{8,15}/g)) {
    if (m[0]) out.add(m[0])
  }
  const runs = s.replace(/\D/g, ' ').trim().split(/\s+/)
  for (const part of runs) {
    if (part.length >= 8 && part.length <= 15) out.add(part)
  }
  return [...out]
}

/** Números de pedido citados em textos enviados pelo bot (notificações). */
function extractLikelyOrderNumbersFromWaBody(text: string): string[] {
  const raw = String(text || '')
  const out: string[] = []
  const seen = new Set<string>()
  const patterns = [
    /\*Pedido:?\*\s*[:\s]*(\d{3,8})/gi,
    /\*Pedido\s+(\d{3,8})/gi,
    /📦\s*\*?\s*Pedido:?\*?\s*[:\s]*\*?\s*(\d{3,8})\b/gi,
    /\bPedido\s+(\d{3,8})\b/gi,
    /\bPedido\s*[#:*]\s*(\d{3,8})\b/gi,
    /\bpedido\s*[#:*\s]+(\d{3,8})\b/gi,
    /pagamento\s+do\s+pedido\s+\*\s*(\d{3,8})\s*\*/gi,
    /pedido\s+\*\s*(\d{3,8})\s*\*/gi,
    /pedido\s*n[ºo°]\s*(\d{3,8})/gi,
    /\bn[ºo°]\s*(\d{3,8})\b/gi,
    /#(\d{3,8})\b/g,
  ]
  for (const re of patterns) {
    for (const m of raw.matchAll(re)) {
      const n = m[1]?.trim()
      if (!n || seen.has(n)) continue
      seen.add(n)
      out.push(n)
    }
  }
  return out
}

function orderNumberDbLookupVariants(raw: string): string[] {
  const d = String(raw || '').replace(/\D/g, '')
  if (!d) return []
  const s = new Set<string>([d, d.padStart(4, '0'), d.padStart(6, '0')])
  const stripped = d.replace(/^0+/, '') || d
  if (stripped !== d) {
    s.add(stripped)
    s.add(stripped.padStart(4, '0'))
  }
  return [...s]
}

/**
 * Fallback quando telefone/colunas não batem: últimas mensagens OUT da conversa costumam trazer
 * "Pedido: 0123" (confirmação, produção, entrega). Só encontra pedidos do mesmo tenant.
 */
async function tryLoadOrderFromOutboundNotificationBodies<S extends Prisma.OrderSelect>(
  tenantId: string,
  contactKeys: string[],
  orderSelect: S
): Promise<Prisma.OrderGetPayload<{ select: S }> | null> {
  const uniq = new Set(contactKeys.filter(Boolean))
  const phoneVars: string[] = []
  for (const k of uniq) {
    phoneVars.push(...buildBrazilOrderPhoneDigitVariants(k))
  }
  const digitSlice = [...new Set(phoneVars)].slice(0, 40)
  if (digitSlice.length) {
    const more = await findConversationContactIdsByDigitVariants(tenantId, digitSlice)
    for (const c of more) uniq.add(c)
  }
  const uniqArr = [...uniq].slice(0, 50)
  if (!uniqArr.length) return null
  const convs = await prisma.whatsAppConversation.findMany({
    where: { tenantId, contactId: { in: uniqArr } },
    select: { id: true },
  })
  if (!convs.length) return null
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const msgs = await prisma.whatsAppMessage.findMany({
    where: {
      tenantId,
      direction: 'OUT',
      conversationId: { in: convs.map((c) => c.id) },
      createdAt: { gte: since },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { body: true },
  })
  for (const m of msgs) {
    const nums = extractLikelyOrderNumbersFromWaBody(m.body || '')
    for (const num of nums) {
      for (const on of orderNumberDbLookupVariants(num)) {
        const one = await prisma.order.findFirst({
          where: {
            tenantId,
            status: { not: 'CANCELLED' },
            orderNumber: on,
          },
          orderBy: { createdAt: 'desc' },
          select: orderSelect,
        })
        if (one) return one
      }
    }
  }
  return null
}

type OrderForEta = {
  status: string
  paymentStatus: string
  type: string
  createdAt: Date
  deliveryZone: { estimatedTime: number | null } | null
  statusHistory: Array<{ status: string; createdAt: Date }>
}

function computeDeliveryEtaForOrder(order: OrderForEta, defaultEstimatedDeliveryMinutes: number | null) {
  const estimatedMinutes =
    (order.deliveryZone?.estimatedTime && order.deliveryZone.estimatedTime > 0
      ? order.deliveryZone.estimatedTime
      : null) ??
    (defaultEstimatedDeliveryMinutes && defaultEstimatedDeliveryMinutes > 0
      ? defaultEstimatedDeliveryMinutes
      : null)

  if (order.paymentStatus === 'pending' && order.status === 'PENDING') {
    return {
      preparingStartedAt: null as string | null,
      estimatedDeliveryMinutes: estimatedMinutes,
      elapsedPreparingMinutes: null as number | null,
      remainingDeliveryMinutes: null as number | null,
      isDelayed: false,
      deliveryEtaGuidance:
        estimatedMinutes != null
          ? `O pedido ainda está aguardando a *confirmação do pagamento*. Quando confirmar, a loja costuma preparar em cerca de *${formatMinutesPtBr(estimatedMinutes)}*.`
          : `O pedido ainda está aguardando a *confirmação do pagamento*. Assim que confirmar, a loja inicia a preparação.`,
    }
  }

  if (order.status === 'DELIVERED') {
    return {
      preparingStartedAt: null as string | null,
      estimatedDeliveryMinutes: estimatedMinutes,
      elapsedPreparingMinutes: null as number | null,
      remainingDeliveryMinutes: null as number | null,
      isDelayed: false,
      deliveryEtaGuidance:
        'Esse pedido já consta como *entregue* por aqui. Se algo não chegou, me avise que encaminho para a loja.',
    }
  }

  if (order.status === 'READY' && (order.type === 'PICKUP' || order.type === 'DINE_IN')) {
    return {
      preparingStartedAt: null as string | null,
      estimatedDeliveryMinutes: estimatedMinutes,
      elapsedPreparingMinutes: null as number | null,
      remainingDeliveryMinutes: null as number | null,
      isDelayed: false,
      deliveryEtaGuidance: 'Seu pedido está *pronto*! Pode passar na loja para retirar quando puder.',
    }
  }

  const hist = order.statusHistory || []
  const preparingStartedAt =
    hist.find((h) => h.status === 'PREPARING')?.createdAt ??
    hist.find((h) => h.status === 'CONFIRMED')?.createdAt ??
    order.createdAt

  const outEvents = hist.filter((h) => h.status === 'OUT_FOR_DELIVERY')
  const outForDeliveryAt = outEvents.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0]?.createdAt

  if (order.status === 'OUT_FOR_DELIVERY' && outForDeliveryAt) {
    const elapsedSinceOut = Math.max(0, Math.floor((Date.now() - outForDeliveryAt.getTime()) / 60000))
    const isLate = estimatedMinutes != null && elapsedSinceOut > estimatedMinutes
    return {
      preparingStartedAt: preparingStartedAt.toISOString(),
      estimatedDeliveryMinutes: estimatedMinutes,
      elapsedPreparingMinutes: elapsedSinceOut,
      remainingDeliveryMinutes:
        estimatedMinutes != null ? Math.max(0, estimatedMinutes - elapsedSinceOut) : null,
      isDelayed: isLate,
      deliveryEtaGuidance: isLate
        ? 'Peço desculpas pela demora na entrega 🙏 Estamos com *alta demanda*, mas seu pedido *já saiu* e está a caminho — deve chegar bem rapidinho!'
        : `Seu pedido *já saiu para entrega*! Saiu há cerca de *${formatMinutesPtBr(elapsedSinceOut)}*. Deve chegar aí em breve.`,
    }
  }

  if (!estimatedMinutes) {
    return {
      preparingStartedAt: preparingStartedAt.toISOString(),
      estimatedDeliveryMinutes: null,
      elapsedPreparingMinutes: null,
      remainingDeliveryMinutes: null,
      isDelayed: false,
      deliveryEtaGuidance:
        order.status === 'PREPARING' || order.status === 'CONFIRMED' || order.status === 'READY'
          ? 'Seu pedido está em *preparação* na loja. Em instantes o status atualiza por aqui!'
          : null,
    }
  }

  const elapsedPreparingMinutes = Math.max(
    0,
    Math.floor((Date.now() - preparingStartedAt.getTime()) / 60000)
  )
  const remainingDeliveryMinutes = Math.max(0, estimatedMinutes - elapsedPreparingMinutes)
  const isDelayed = elapsedPreparingMinutes > estimatedMinutes

  const deliveryEtaGuidance = isDelayed
    ? 'Peço desculpas pelo atraso 🙏 Estamos com *bem mais pedidos* que o normal, mas seu pedido já está em *fase final* e está quase saindo. Agradeço a paciência!'
    : `Seu pedido está sendo preparado há cerca de *${formatMinutesPtBr(elapsedPreparingMinutes)}*. A previsão da loja é ~*${formatMinutesPtBr(estimatedMinutes)}*, então faltam aproximadamente *${formatMinutesPtBr(remainingDeliveryMinutes)}* para ficar pronto.`

  return {
    preparingStartedAt: preparingStartedAt.toISOString(),
    estimatedDeliveryMinutes: estimatedMinutes,
    elapsedPreparingMinutes,
    remainingDeliveryMinutes,
    isDelayed,
    deliveryEtaGuidance,
  }
}

/** Resposta pronta em português para atalho determinístico (prazo / status). */
export function formatOrderStatusToolResultForCustomer(result: {
  found: boolean
  message?: string
  orders?: Array<{
    number: string
    status: string
    paymentStatus?: string
    deliveryEtaGuidance: string | null
  }>
}): string {
  if (!result.found || !result.orders?.length) {
    return (
      result.message ||
      'Não consegui confirmar o andamento do seu pedido por aqui com segurança agora. Peço um instante — a loja te responde por aqui em seguida.'
    )
  }
  const o = result.orders[0]
  /** Um só `\n` — `\n\n` faz o webhook partir em 2 mensagens (1º só o título) e expõe corrida com o sequenciador. */
  const head = `Sobre o pedido *#${o.number}*:\n`
  if (o.deliveryEtaGuidance) return head + o.deliveryEtaGuidance
  return head + 'Estamos acompanhando o andamento com a loja.'
}

function splitRequestedChunks(text: string): string[] {
  const cleaned = normalizeText(text)
    .replace(/\b(com|recheio|recheios|adicional|adicionais|complemento|complementos)\b/g, ' ')
    .replace(/[\/|;]+/g, ',')
    .replace(/\be\b/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return []
  return cleaned
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length >= 3)
}

type ExtraLike = {
  id: string
  name: string
  price: number
  kind?: string | null
  groupKey?: string | null
  chargeEvenIfIncluded?: boolean
}

function scoreExtraMatch(chunk: string, extra: ExtraLike): number {
  const chunkNorm = normalizeText(chunk)
  const extraNorm = normalizeText(extra.name)
  if (!chunkNorm || !extraNorm) return 0
  if (chunkNorm === extraNorm) return 100
  if (extraNorm.includes(chunkNorm)) return 85
  if (chunkNorm.includes(extraNorm)) return 75

  const chunkTokens = tokenize(chunkNorm)
  const extraTokens = tokenize(extraNorm)
  if (!chunkTokens.length || !extraTokens.length) return 0
  const overlap = extraTokens.filter((t) => chunkTokens.includes(t)).length
  if (!overlap) return 0
  const coverage = overlap / extraTokens.length
  if (coverage >= 1) return 80
  if (coverage >= 0.5) return 55
  return 0
}

type ExtrasMapResult = {
  matched: ExtraLike[]
  /** chunks where multiple extras tied with the same score — agent must ask the user */
  ambiguous: Array<{ chunk: string; candidates: ExtraLike[] }>
  /**
   * Cliente disse algo genérico ("carne", "queijo") e só existe uma opção no cardápio,
   * mas com nome diferente — precisa confirmar antes de anotar (não chutar silenciosamente).
   */
  pendingSingleGenericConfirm: Array<{ chunk: string; extra: ExtraLike }>
}

/** Termos genéricos: se o match não for exato (score < 100), pedir confirmação quando há só 1 opção */
const GENERIC_EXTRA_CHUNKS_REQUIRING_CONFIRM = new Set(['carne', 'queijo'])

function mapRequestedExtras(matchSource: string, extras: ExtraLike[]): ExtrasMapResult {
  const allChunks = splitRequestedChunks(matchSource)
  // Deduplicate chunks by normalized value — prevents double-matching when notes and contextText
  // describe the same ingredients (e.g., "queijo" appearing twice → Queijo Mussarela + Queijo Coalho)
  const seenChunks = new Set<string>()
  const chunks = allChunks.filter((c) => {
    const key = normalizeText(c)
    if (seenChunks.has(key)) return false
    seenChunks.add(key)
    return true
  })
  const matched: ExtraLike[] = []
  const ambiguous: Array<{ chunk: string; candidates: ExtraLike[] }> = []
  const pendingSingleGenericConfirm: Array<{ chunk: string; extra: ExtraLike }> = []
  const usedIds = new Set<string>()

  for (const chunk of chunks) {
    const scored = extras
      .filter((e) => !usedIds.has(e.id))
      .map((e) => ({ extra: e, score: scoreExtraMatch(chunk, e) }))
      .filter((s) => s.score >= 55)
      .sort((a, b) => b.score - a.score)

    if (scored.length === 0) continue

    const topScore = scored[0].score
    const topMatches = scored.filter((s) => s.score === topScore)

    if (topMatches.length === 1) {
      const sc = topMatches[0]
      const chunkNorm = normalizeText(chunk)
      const extraNorm = normalizeText(sc.extra.name)
      // Ex.: disse "carne" mas no cardápio só existe "Carne Moída" — não anotar no escuro; pedir confirmação
      if (
        GENERIC_EXTRA_CHUNKS_REQUIRING_CONFIRM.has(chunkNorm) &&
        sc.score < 100 &&
        extraNorm !== chunkNorm
      ) {
        pendingSingleGenericConfirm.push({ chunk, extra: sc.extra })
        continue
      }
      matched.push(sc.extra)
      usedIds.add(sc.extra.id)
    } else {
      // Multiple extras with the same score — ambiguous, must ask user
      ambiguous.push({ chunk, candidates: topMatches.map((m) => m.extra) })
    }
  }
  return { matched, ambiguous, pendingSingleGenericConfirm }
}

function userExplicitlyAskedForBeverage(message: string | undefined, lastOutbound: string | undefined): boolean {
  const user = normalizeText(message || '')
  const hasDrinkWord =
    /\b(coca|fanta|guarana|guaran[aá]|refrigerante|refri|suco|agua|água|bebida|lata|sprite|pepsi)\b/.test(user)
  if (hasDrinkWord) return true
  const isSimpleYes = SIMPLE_YES_REGEX.test(String(message || '').trim())
  if (!isSimpleYes) return false
  const prev = normalizeText(lastOutbound || '')
  return /\b(vai querer|quer)\b.*\b(coca|fanta|refrigerante|refri|suco|agua|água|bebida)\b/.test(prev)
}

function isLikelyBeverage(product: ResolvedProduct): boolean {
  const n = normalizeText(product.name)
  const c = normalizeText(product.categoryName || '')
  return (
    /\b(coca|fanta|guarana|guaran[aá]|refrigerante|refri|suco|agua|água|lata|sprite|pepsi)\b/.test(n) ||
    /\b(bebida|refrigerante|sucos?|agua|água)\b/.test(c)
  )
}

function normalizeNotesForCompare(value: string): string {
  return normalizeText(value).replace(/\s+/g, ' ')
}

function compactNote(value: string): string {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function splitNoteParts(value: string): string[] {
  const cleaned = compactNote(value)
  if (!cleaned) return []
  return cleaned
    .split(/[\n;,|]+/)
    .map((part) => compactNote(part))
    .filter(Boolean)
}

type NoteConflictGroup = {
  id: string
  aliases: string[]
}

const NOTE_CONFLICT_GROUPS: NoteConflictGroup[] = [
  {
    id: 'meat-doneness',
    aliases: [
      'mal passado',
      'ao ponto para mal',
      'ao ponto',
      'ao ponto pra mal',
      'bem passado',
    ],
  },
  {
    id: 'onion',
    aliases: ['com cebola', 'sem cebola', 'tirar cebola', 'sem a cebola'],
  },
  {
    id: 'sugar',
    aliases: ['com acucar', 'sem acucar', 'com açúcar', 'sem açúcar', 'pouco açúcar', 'pouco acucar'],
  },
  {
    id: 'ice',
    aliases: ['com gelo', 'sem gelo', 'pouco gelo', 'muito gelo'],
  },
  {
    id: 'pepper',
    aliases: ['com pimenta', 'sem pimenta', 'pimenta a parte', 'pimenta à parte'],
  },
  {
    id: 'lactose',
    aliases: ['com lactose', 'sem lactose', 'zero lactose', 'sem leite', 'com leite'],
  },
  {
    id: 'tomato',
    aliases: ['com tomate', 'sem tomate', 'tirar tomate', 'sem o tomate'],
  },
  {
    id: 'lettuce',
    aliases: ['com alface', 'sem alface', 'tirar alface', 'sem a alface'],
  },
  {
    id: 'cheese',
    aliases: ['com queijo', 'sem queijo', 'tirar queijo', 'queijo a parte', 'queijo à parte'],
  },
  {
    id: 'mayonnaise',
    aliases: ['com maionese', 'sem maionese', 'maionese a parte', 'maionese à parte'],
  },
  {
    id: 'ketchup',
    aliases: ['com ketchup', 'sem ketchup', 'ketchup a parte', 'ketchup à parte'],
  },
  {
    id: 'mustard',
    aliases: ['com mostarda', 'sem mostarda', 'mostarda a parte', 'mostarda à parte'],
  },
  {
    id: 'salt',
    aliases: ['com sal', 'sem sal', 'pouco sal', 'sem muito sal'],
  },
  {
    id: 'spiciness',
    aliases: ['picante', 'nao picante', 'não picante', 'leve de pimenta', 'muito picante'],
  },
]

function resolveConflictKey(part: string): string | null {
  const normalized = normalizeNotesForCompare(part)
  if (!normalized) return null
  for (const group of NOTE_CONFLICT_GROUPS) {
    for (const alias of group.aliases) {
      if (normalized.includes(normalizeNotesForCompare(alias))) {
        return group.id
      }
    }
  }
  return null
}

function mergeItemNotes(existingNote: string | null | undefined, incomingNote: string | null | undefined): string | null {
  const existingParts = splitNoteParts(existingNote || '')
  const incomingParts = splitNoteParts(incomingNote || '')
  if (!existingParts.length && !incomingParts.length) return null

  const merged: string[] = []
  const seen = new Set<string>()
  const conflictIndexByGroup = new Map<string, number>()

  for (const part of [...existingParts, ...incomingParts]) {
    const key = normalizeNotesForCompare(part)
    if (!key || seen.has(key)) continue
    const conflictGroup = resolveConflictKey(part)

    if (conflictGroup && conflictIndexByGroup.has(conflictGroup)) {
      const prevIdx = conflictIndexByGroup.get(conflictGroup)!
      const prevPart = merged[prevIdx]
      if (prevPart) {
        seen.delete(normalizeNotesForCompare(prevPart))
      }
      merged[prevIdx] = part
      seen.add(key)
      continue
    }

    seen.add(key)
    if (conflictGroup) {
      conflictIndexByGroup.set(conflictGroup, merged.length)
    }
    merged.push(part)
  }

  return merged.length ? merged.join('; ') : null
}

function normalizeForCompare(value: string | null | undefined): string {
  return normalizeText(String(value || ''))
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function canMergeCartLines(existingNotes: string | null | undefined, incomingNotes: string | null | undefined): boolean {
  const a = normalizeForCompare(existingNotes)
  const b = normalizeForCompare(incomingNotes)
  // Both empty → same product with no customizations → can merge
  if (!a && !b) return true
  // One has notes and the other doesn't → different compositions → never merge
  // (prevents a bare "Sim" re-triggering add_to_cart from corrupting a build-your-own item)
  if (!a || !b) return false
  return a === b || a.includes(b) || b.includes(a)
}

async function getOrCreateActiveCart(ctx: ToolContext) {
  const existing = await prisma.whatsAppAiCart.findFirst({
    where: {
      tenantId: ctx.tenantId,
      sessionId: ctx.sessionId,
      contactId: ctx.contactId,
      status: WhatsAppAiCartStatus.ACTIVE,
    },
    orderBy: { createdAt: 'desc' },
  })
  if (existing) return existing

  try {
    return await prisma.whatsAppAiCart.create({
      data: {
        tenantId: ctx.tenantId,
        sessionId: ctx.sessionId,
        contactId: ctx.contactId,
        status: WhatsAppAiCartStatus.ACTIVE,
      },
    })
  } catch {
    // Corrida: outro request criou o carrinho simultaneamente — busca o existente
    const raceWinner = await prisma.whatsAppAiCart.findFirst({
      where: {
        tenantId: ctx.tenantId,
        sessionId: ctx.sessionId,
        contactId: ctx.contactId,
        status: WhatsAppAiCartStatus.ACTIVE,
      },
      orderBy: { createdAt: 'desc' },
    })
    if (!raceWinner) throw new Error('Não foi possível criar ou encontrar carrinho ativo')
    return raceWinner
  }
}

async function resolveProduct(
  tenantId: string,
  input: { productId?: string; productName?: string; notes?: string; contextText?: string }
): Promise<ResolvedProduct | null> {
  if (input.productId) {
    const byId = await prisma.product.findFirst({
      where: { id: input.productId, tenantId, isActive: true },
      select: {
        id: true,
        name: true,
        price: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
        category: {
          select: {
            name: true,
            availabilityEnabled: true,
            availabilitySchedule: true,
            availabilityMode: true,
          },
        },
        isBuildYourOwn: true,
        buildYourOwnRecheiosLabel: true,
        buildYourOwnMaxRecheiosIncluded: true,
        buildYourOwnPricePerExtraRecheio: true,
        buildYourOwnMaxExtrasIncluded: true,
        buildYourOwnPricePerExtraAdicional: true,
        buildYourOwnCustomGroups: true,
      },
    })
    if (byId && getAvailabilityStatus(byId, byId.category).available) {
      return { ...byId, categoryName: byId.category?.name || null }
    }
  }

  if (!input.productName) return null
  const wanted = normalizeText(input.productName)
  if (!wanted) return null

  const products = await prisma.product.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      price: true,
      availabilityEnabled: true,
      availabilitySchedule: true,
      availabilityMode: true,
      category: {
        select: {
          name: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
        },
      },
      isBuildYourOwn: true,
      buildYourOwnRecheiosLabel: true,
      buildYourOwnMaxRecheiosIncluded: true,
      buildYourOwnPricePerExtraRecheio: true,
      buildYourOwnMaxExtrasIncluded: true,
      buildYourOwnPricePerExtraAdicional: true,
      buildYourOwnCustomGroups: true,
      extras: {
        where: { isActive: true, isOutOfStock: false },
        select: { id: true, name: true, price: true, kind: true, groupKey: true, chargeEvenIfIncluded: true },
      },
    },
    take: 500,
  })
  const availableProducts = products.filter((p) => getAvailabilityStatus(p, p.category).available)

  const exact = availableProducts.find((p) => normalizeText(p.name) === wanted)
  // For non-buildable: return early. For build-your-own: fall through to extras inference below.
  if (exact && !exact.isBuildYourOwn) return { ...exact, categoryName: exact.category?.name || null }

  const partial = availableProducts.find((p) => normalizeText(p.name).includes(wanted))
  if (partial && !partial.isBuildYourOwn) return { ...partial, categoryName: partial.category?.name || null }

  // Token-overlap match: handles abbreviations and hyphens (e.g. "coca lata" → "Coca-Cola Lata")
  const wantedTokens = tokenize(wanted)
  if (wantedTokens.length > 0) {
    const tokenMatch = availableProducts.find((p) => {
      if (p.isBuildYourOwn) return false
      const productTokens = tokenize(p.name)
      if (!productTokens.length) return false
      const matchCount = wantedTokens.filter((t) => productTokens.includes(t)).length
      return matchCount >= Math.ceil(wantedTokens.length * 0.7)
    })
    if (tokenMatch) return { ...tokenMatch, categoryName: tokenMatch.category?.name || null }
  }

  // Build-your-own path: resolve extras from notes + contextText.
  // Priority: exact match (by name) > partial match > keyword search across all buildable products.
  const foundByName = (exact ?? partial) ?? null
  const composableCandidates = availableProducts.filter((p) => p.isBuildYourOwn)
  if (!composableCandidates.length && !foundByName) return null

  // When notes is provided by the AI, it already has the extracted ingredients — use it as the
  // primary source to avoid double-counting items that appear in both notes and contextText.
  const extrasSource = input.notes?.trim() ? input.notes : (input.contextText || input.productName || '')
  const matchSource = [input.productName || '', extrasSource].join(' ')
  const text = normalizeText(matchSource || input.productName)
  const baseByKeyword =
    foundByName ??
    composableCandidates.find((p) => {
      const baseName = normalizeText(p.name)
      if (!baseName) return false
      const tokens = baseName.split(/\s+/).filter((t) => t.length >= 4)
      return tokens.some((token) => text.includes(token))
    })

  if (!baseByKeyword) return null

  const requestTokens = tokenize(matchSource || input.productName)
  const { matched: mappedByChunks, ambiguous, pendingSingleGenericConfirm } = mapRequestedExtras(
    matchSource,
    baseByKeyword.extras || []
  )

  // Chunk genérico com uma só opção no cardápio: confirmação obrigatória antes de anotar
  if (pendingSingleGenericConfirm.length > 0 && ambiguous.length === 0) {
    const p = pendingSingleGenericConfirm[0]
    return {
      id: baseByKeyword.id,
      name: baseByKeyword.name,
      price: baseByKeyword.price,
      isBuildYourOwn: true,
      buildYourOwnRecheiosLabel: baseByKeyword.buildYourOwnRecheiosLabel,
      buildYourOwnMaxRecheiosIncluded: baseByKeyword.buildYourOwnMaxRecheiosIncluded,
      buildYourOwnPricePerExtraRecheio: baseByKeyword.buildYourOwnPricePerExtraRecheio,
      buildYourOwnMaxExtrasIncluded: baseByKeyword.buildYourOwnMaxExtrasIncluded,
      buildYourOwnPricePerExtraAdicional: baseByKeyword.buildYourOwnPricePerExtraAdicional,
      buildYourOwnCustomGroups: baseByKeyword.buildYourOwnCustomGroups,
      inferredNotes: null,
      inferredExtras: [],
      singleGenericConfirm: { chunk: p.chunk, extraName: p.extra.name, extraId: p.extra.id },
      categoryName: baseByKeyword.category?.name || null,
    }
  }

  const matchedExtrasRaw = (baseByKeyword.extras || []).filter((extra) => {
    if (mappedByChunks.some((mapped) => mapped.id === extra.id)) return true
    const extraName = normalizeText(extra.name)
    if (!extraName) return false
    if (text.includes(extraName)) return true
    const extraTokens = tokenize(extra.name)
    if (!extraTokens.length || !requestTokens.length) return false
    const overlap = extraTokens.filter((token) => requestTokens.includes(token)).length
    if (extraTokens.length === 1) return overlap === 1
    return overlap === extraTokens.length
  })
  const matchedExtras = uniqueBy(matchedExtrasRaw, (item) => normalizeText(item.name))

  // Notas legíveis para o cliente e checkout — sem prefixo técnico "Montagem solicitada"
  const inferredNotes = matchedExtras.length
    ? matchedExtras.map((item) => item.name).join('; ')
    : `Pedido: ${input.productName}`

  return {
    id: baseByKeyword.id,
    name: baseByKeyword.name,
    price: baseByKeyword.price,
    isBuildYourOwn: true,
    buildYourOwnRecheiosLabel: baseByKeyword.buildYourOwnRecheiosLabel,
    buildYourOwnMaxRecheiosIncluded: baseByKeyword.buildYourOwnMaxRecheiosIncluded,
    buildYourOwnPricePerExtraRecheio: baseByKeyword.buildYourOwnPricePerExtraRecheio,
    buildYourOwnMaxExtrasIncluded: baseByKeyword.buildYourOwnMaxExtrasIncluded,
    buildYourOwnPricePerExtraAdicional: baseByKeyword.buildYourOwnPricePerExtraAdicional,
    buildYourOwnCustomGroups: baseByKeyword.buildYourOwnCustomGroups,
    inferredNotes,
    inferredExtras: matchedExtras.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      kind: item.kind,
      groupKey: item.groupKey,
      chargeEvenIfIncluded: item.chargeEvenIfIncluded,
    })),
    ambiguousExtras: ambiguous.length > 0
      ? ambiguous.map((a) => ({
          chunk: a.chunk,
          candidates: a.candidates.map((c) => ({ id: c.id, name: c.name })),
        }))
      : undefined,
    categoryName: baseByKeyword.category?.name || null,
  }
}

async function buildCartSummary(cartId: string) {
  const items = await prisma.whatsAppAiCartItem.findMany({
    where: { cartId },
    orderBy: { createdAt: 'asc' },
  })
  const subtotal = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0)

  // Retorna texto já formatado para a IA não precisar fazer contas
  const itemLines = items.map((item) => {
    const meta = (item.metadata as Record<string, unknown> | null) ?? {}
    const additionalCharge = Number(meta.additionalCharge ?? 0)
    const basePrice = item.unitPrice - additionalCharge
    const priceText = additionalCharge > 0
      ? `R$ ${basePrice.toFixed(2).replace('.', ',')} + R$ ${additionalCharge.toFixed(2).replace('.', ',')} extra = R$ ${item.unitPrice.toFixed(2).replace('.', ',')} p/un`
      : `R$ ${item.unitPrice.toFixed(2).replace('.', ',')} p/un`
    const notesClean = (item.notes ?? '')
      .replace(/Adicional de montagem.*$/i, '')
      .replace(/^Montagem solicitada:?\s*/i, '')
      .replace(/^Montagem solicitada pelo cliente:\s*/i, '')
      .trim()
    return `• ${item.quantity}x ${item.productName} — ${priceText}${notesClean ? ` (${notesClean})` : ''}`
  })

  return {
    // INSTRUÇÃO: apresente os dados abaixo exatamente como estão. Não recalcule nada.
    cartLines: itemLines,
    totalFormatted: `R$ ${subtotal.toFixed(2).replace('.', ',')}`,
    // Campos numéricos para uso interno (checkout) — não use para mostrar preço ao cliente
    _internal_subtotal: subtotal,
    _internal_items: items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  }
}

function parseCustomGroupRules(raw: unknown): Record<string, { label: string; maxIncluded: number; pricePerExtra: number }> {
  const out: Record<string, { label: string; maxIncluded: number; pricePerExtra: number }> = {}
  if (!raw) return out

  const readRule = (key: string, value: any) => {
    const maxIncluded = Number(
      value?.maxIncluded ??
      value?.maxFree ??
      value?.included ??
      value?.includedCount ??
      value?.includedLimit ??
      value?.freeLimit ??
      0
    )
    const pricePerExtra = Number(
      value?.pricePerExtra ??
      value?.additionalPrice ??
      value?.extraPrice ??
      value?.extraUnitPrice ??
      value?.price ??
      0
    )
    out[normalizeText(key)] = {
      label: String(value?.label || value?.name || key || 'grupo'),
      maxIncluded: Number.isFinite(maxIncluded) ? Math.max(0, maxIncluded) : 0,
      pricePerExtra: Number.isFinite(pricePerExtra) ? Math.max(0, pricePerExtra) : 0,
    }
  }

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const key = String(entry?.key || entry?.groupKey || entry?.id || entry?.name || '').trim()
      if (!key) continue
      readRule(key, entry)
    }
    return out
  }

  if (typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      readRule(key, value)
    }
  }
  return out
}

function calcBuildYourOwnAdditional(product: ResolvedProduct) {
  const selected = Array.isArray(product.inferredExtras) ? product.inferredExtras : []
  if (!product.isBuildYourOwn || selected.length === 0) {
    return { additional: 0, explanation: null as string | null }
  }

  const customRules = parseCustomGroupRules(product.buildYourOwnCustomGroups)
  const buckets = new Map<string, {
    label: string
    maxIncluded: number
    fallbackPrice: number
    items: Array<NonNullable<ResolvedProduct['inferredExtras']>[number]>
  }>()

  for (const item of selected) {
    const kind = normalizeText(item.kind || 'recheio')
    const groupKeyNorm = normalizeText(item.groupKey || '')
    const customRule = groupKeyNorm ? customRules[groupKeyNorm] : undefined
    const bucketKey = customRule ? `group:${groupKeyNorm}` : (kind === 'recheio' ? 'recheio' : 'extra')
    const label =
      customRule?.label ||
      (kind === 'recheio'
        ? (String(product.buildYourOwnRecheiosLabel || 'Recheios'))
        : groupKeyNorm || 'Adicionais')
    const maxIncluded = customRule
      ? customRule.maxIncluded
      : kind === 'recheio'
        ? Math.max(0, Number(product.buildYourOwnMaxRecheiosIncluded ?? 0))
        : Math.max(0, Number(product.buildYourOwnMaxExtrasIncluded ?? 0))
    const fallbackPrice = customRule
      ? customRule.pricePerExtra
      : kind === 'recheio'
        ? Math.max(0, Number(product.buildYourOwnPricePerExtraRecheio ?? 0))
        : Math.max(0, Number(product.buildYourOwnPricePerExtraAdicional ?? 0))

    const existing = buckets.get(bucketKey)
    if (existing) {
      existing.items.push(item)
      continue
    }
    buckets.set(bucketKey, { label, maxIncluded, fallbackPrice, items: [item] })
  }

  let additional = 0
  const details: string[] = []
  for (const bucket of buckets.values()) {
    const alwaysCharged = bucket.items.filter((item) => Boolean(item.chargeEvenIfIncluded))
    const regular = bucket.items.filter((item) => !item.chargeEvenIfIncluded)
    let bucketAdditional = 0

    for (const item of alwaysCharged) {
      bucketAdditional += item.price > 0 ? item.price : bucket.fallbackPrice
    }

    const overflowCount = Math.max(0, regular.length - bucket.maxIncluded)
    if (overflowCount > 0) {
      const overflowItems = regular.slice(bucket.maxIncluded)
      for (const item of overflowItems) {
        bucketAdditional += item.price > 0 ? item.price : bucket.fallbackPrice
      }
    }

    if (bucketAdditional > 0) {
      additional += bucketAdditional
      details.push(`${bucket.label}: R$ ${bucketAdditional.toFixed(2).replace('.', ',')}`)
    }
  }

  if (additional <= 0 || details.length === 0) {
    return { additional: 0, explanation: null as string | null }
  }

  const explanation = `Adicional de montagem/opções aplicado (${details.join(' | ')}).`
  return { additional, explanation }
}

export const aiToolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'get_menu',
      description:
        'Retorna produtos ativos e, quando houver query, também adicionais/opções (extras), recheios, bebidas/refrigerantes e dados cadastrados nos produtos. Use sempre que o cliente perguntar se tem produto, recheio, extra/adicional, bebida/refrigerante ou "o que vem no..." produto. Use query com o nome do produto, ingrediente, bebida ou extra (ex.: temaki especial, pastel, refrigerante, cream cheese, shimeji). Nunca invente item, composição ou preço: se items e extras vierem vazios para a dúvida do cliente, diga que não encontrou no cadastro.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Filtro por nome de produto, categoria ou extra/adicional.' },
          limit: { type: 'number', description: 'Limite opcional de linhas retornadas por lista (padrão 40, máx. 80).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_to_cart',
      description:
        'Adiciona itens ao carrinho temporário da conversa com base no que o cliente pediu.',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                productId: { type: 'string' },
                productName: { type: 'string' },
                quantity: { type: 'number' },
                notes: { type: 'string' },
              },
            },
          },
        },
        required: ['items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'finalize',
      description:
        'Finaliza o carrinho temporário e gera link de checkout do iDelivery com pedido pronto para pagamento.',
      parameters: {
        type: 'object',
        properties: {
          customerName: { type: 'string' },
          customerPhone: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_customer_history',
      description:
        'Retorna histórico de pedidos anteriores e preferências do cliente (ex: itens favoritos, restrições). Use para personalizar o atendimento.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_preference',
      description:
        'Salva preferência ou restrição do cliente (ex: "sem cebola", "bem passado", "favorito: Tapioca Premium").',
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['dislike', 'like', 'note'],
            description: 'Tipo: dislike (não gosta), like (favorito), note (observação geral).',
          },
          value: { type: 'string', description: 'O item ou nota a salvar.' },
        },
        required: ['type', 'value'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_order_status',
      description:
        'OBRIGATÓRIO antes de falar de prazo ou "não achei pedido": consulta pedidos recentes do cliente (telefone do WhatsApp, memória ou número que ele digitou). Use quando perguntar: cadê o pedido, status, vai demorar, quanto tempo, previsão, quando chega/sai, atraso, já saiu, está pronto, rastreio, onde está a entrega, etc.',
      parameters: {
        type: 'object',
        properties: {
          phoneHint: {
            type: 'string',
            description:
              'Telefone que o cliente informou na mensagem (só dígitos ou com formatação). Opcional.',
          },
          orderId: {
            type: 'string',
            description: 'ID interno do pedido (cuid) se souber — quase nunca necessário.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_loyalty_status',
      description:
        'Consulta cashback e cartão fidelidade do cliente (saldo, carimbos, recompensa disponível, quantos pedidos faltam). Use quando perguntar sobre fidelidade, carimbos, pontos, cashback, saldo, crédito, recompensa, brinde, pedido grátis ou clube VIP.',
      parameters: {
        type: 'object',
        properties: {
          phoneHint: {
            type: 'string',
            description: 'Telefone informado pelo cliente. Opcional; se não vier, usa o contato do WhatsApp/memória.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate_delivery',
      description:
        'Calcula a taxa e tempo estimado de entrega com base no bairro ou CEP informado pelo cliente.',
      parameters: {
        type: 'object',
        properties: {
          neighborhood: { type: 'string', description: 'Bairro do cliente.' },
          zipCode: { type: 'string', description: 'CEP do cliente (apenas números).' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'apply_coupon',
      description:
        'Valida e aplica um cupom de desconto ao carrinho atual. Retorna o valor do desconto se válido.',
      parameters: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'Código do cupom.' },
        },
        required: ['code'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_promotions',
      description:
        'Retorna promoções cadastradas + produtos com desconto no cardápio (preço atual menor que o preço “de”). Use para ofertas do dia, promoções e “tem desconto?”.',
      parameters: { type: 'object', properties: {} },
    },
  },
]

const INFO_ONLY_TOOL_NAMES = new Set([
  'get_menu',
  'get_customer_history',
  'save_preference',
  'get_order_status',
  'get_loyalty_status',
  'calculate_delivery',
  'get_promotions',
])

const ORDER_TOOLS_DISABLED_MESSAGE =
  'Pedidos não são montados pelo WhatsApp. Oriente o cliente a usar o cardápio digital (link público) para montar e finalizar o pedido.'

export const aiToolDefinitionsInfoOnly = aiToolDefinitions.filter((tool) => {
  const name = tool?.function?.name
  return typeof name === 'string' && INFO_ONLY_TOOL_NAMES.has(name)
})

export async function runAiTool(
  toolName: string,
  rawArgs: string | undefined,
  ctx: ToolContext
) {
  let args: any = {}
  if (rawArgs) {
    try {
      args = JSON.parse(rawArgs)
    } catch {
      args = {}
    }
  }

  if (toolName === 'add_to_cart' || toolName === 'finalize' || toolName === 'apply_coupon') {
    return { ok: false, error: ORDER_TOOLS_DISABLED_MESSAGE, ordersViaPublicMenuOnly: true }
  }

  if (toolName === 'get_menu') {
    const limit = Math.min(80, Math.max(1, Number(args?.limit || 40)))
    const queryNorm = normalizeText(String(args?.query || ''))
    const products = await prisma.product.findMany({
      where: {
        tenantId: ctx.tenantId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        tags: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
        isBuildYourOwn: true,
        buildYourOwnRecheiosLabel: true,
        buildYourOwnMinRecheios: true,
        buildYourOwnMaxRecheiosIncluded: true,
        buildYourOwnPricePerExtraRecheio: true,
        buildYourOwnMaxExtrasIncluded: true,
        buildYourOwnPricePerExtraAdicional: true,
        category: {
          select: {
            name: true,
            availabilityEnabled: true,
            availabilitySchedule: true,
            availabilityMode: true,
          },
        },
      },
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
      take: 800,
    })

    const currentlyAvailableProducts = products.filter((p) => getAvailabilityStatus(p, p.category).available)

    let filtered = queryNorm
      ? currentlyAvailableProducts.filter((p) => {
          const name = normalizeText(p.name)
          const cat = normalizeText(p.category?.name || '')
          return (
            matchesCatalogQueryExpanded(name, queryNorm) ||
            matchesCatalogQueryExpanded(cat, queryNorm)
          )
        })
      : currentlyAvailableProducts

    if (queryNorm && filtered.length === 0 && isBeverageCatalogQuery(queryNorm)) {
      filtered = currentlyAvailableProducts.filter((p) =>
        productLooksLikeBeverage(p.name, p.category?.name || '')
      )
    }

    let extrasMatched: Array<{
      productId: string
      productName: string
      extraId: string
      extraName: string
      price: number
      kind: string | null
    }> = []

    if (queryNorm) {
      const extraRows = await prisma.productExtra.findMany({
        where: {
          isActive: true,
          isOutOfStock: false,
          product: { tenantId: ctx.tenantId, isActive: true },
        },
        select: {
          id: true,
          name: true,
          price: true,
          kind: true,
          product: {
            select: {
              id: true,
              name: true,
              availabilityEnabled: true,
              availabilitySchedule: true,
              availabilityMode: true,
              category: {
                select: {
                  availabilityEnabled: true,
                  availabilitySchedule: true,
                  availabilityMode: true,
                },
              },
            },
          },
        },
        take: 2000,
      })
      extrasMatched = extraRows
        .filter((row) =>
          matchesCatalogQueryExpanded(normalizeText(row.name), queryNorm) &&
          getAvailabilityStatus(row.product, row.product.category).available
        )
        .map((row) => ({
          productId: row.product.id,
          productName: row.product.name,
          extraId: row.id,
          extraName: row.name,
          price: row.price,
          kind: row.kind,
        }))
    }

    const productOptionsByProduct = new Map<
      string,
      Array<{
        id: string
        name: string
        price: number
        kind: string | null
        groupKey: string | null
        includedByDefault: boolean
      }>
    >()
    const matchedProductIds = filtered.slice(0, Math.min(limit, 30)).map((p) => p.id)
    if (queryNorm && matchedProductIds.length > 0) {
      const optionRows = await prisma.productExtra.findMany({
        where: {
          productId: { in: matchedProductIds },
          isActive: true,
          isOutOfStock: false,
        },
        select: {
          id: true,
          name: true,
          price: true,
          kind: true,
          groupKey: true,
          chargeEvenIfIncluded: true,
          productId: true,
        },
        orderBy: [{ productId: 'asc' }, { kind: 'asc' }, { name: 'asc' }],
        take: 400,
      })
      for (const row of optionRows) {
        const list = productOptionsByProduct.get(row.productId) || []
        list.push({
          id: row.id,
          name: row.name,
          price: row.price,
          kind: row.kind,
          groupKey: row.groupKey,
          includedByDefault: Number(row.price || 0) <= 0 && !row.chargeEvenIfIncluded,
        })
        productOptionsByProduct.set(row.productId, list)
      }
    }

    const items = filtered.slice(0, limit).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description || null,
      price: p.price,
      category: p.category?.name || null,
      tags: p.tags || [],
      isBuildYourOwn: p.isBuildYourOwn,
      buildYourOwnRules: p.isBuildYourOwn
        ? {
            label: p.buildYourOwnRecheiosLabel || null,
            minRecheios: p.buildYourOwnMinRecheios,
            maxRecheiosIncluded: p.buildYourOwnMaxRecheiosIncluded,
            pricePerExtraRecheio: p.buildYourOwnPricePerExtraRecheio,
            maxExtrasIncluded: p.buildYourOwnMaxExtrasIncluded,
            pricePerExtraAdicional: p.buildYourOwnPricePerExtraAdicional,
          }
        : null,
      options: productOptionsByProduct.get(p.id) || [],
    }))
    const extras = extrasMatched.slice(0, limit)

    return {
      ok: true,
      queryUsed: queryNorm || null,
      totalActiveProducts: currentlyAvailableProducts.length,
      countProducts: filtered.length,
      countExtras: extrasMatched.length,
      items,
      extras,
      truncated: filtered.length > limit || extrasMatched.length > limit,
      hint:
        'Somente itens disponíveis no horário atual aparecem em "items", "items.options" e "extras". Para "o que vem no produto", use description, tags e options do item encontrado. Se tudo vier vazio ou nada corresponder à pergunta, não afirme que a loja vende o item, não invente composição nem cite valor — diga que não conseguiu confirmar pelo cardápio e que vai chamar atendimento humanizado.',
    }
  }

  if (toolName === 'add_to_cart') {
    // Só bloqueia "Sim" genérico quando o carrinho JÁ tem itens (evita corrupção).
    // Se o carrinho está vazio, "Sim" é uma confirmação legítima de item pendente —
    // deixar a IA prosseguir com add_to_cart normalmente usando o histórico da conversa.
    if (SIMPLE_YES_REGEX.test(String(ctx.currentUserMessage || '').trim())) {
      const cartForCheck = await prisma.whatsAppAiCart.findFirst({
        where: { tenantId: ctx.tenantId, sessionId: ctx.sessionId, contactId: ctx.contactId, status: WhatsAppAiCartStatus.ACTIVE },
        include: { items: { select: { id: true } } },
        orderBy: { createdAt: 'desc' },
      })
      if (cartForCheck && cartForCheck.items.length > 0) {
        // Carrinho já tem itens: "Sim" não deve adicionar nada novo (proteção anti-corrupção)
        const summary = await buildCartSummary(cartForCheck.id)
        return {
          ok: true,
          cartId: cartForCheck.id,
          added: [],
          ignored: [{ reason: 'Carrinho já tem itens. Confirmação simples não adiciona novo item.' }],
          ...summary,
        }
      }
      // Carrinho vazio: "Sim" confirma o item discutido na conversa — deixar prosseguir
    }

    const incomingItems: CartItemInput[] = Array.isArray(args?.items) ? args.items : []
    if (!incomingItems.length) {
      return { ok: false, error: 'Nenhum item informado para o carrinho.' }
    }

    const cart = await getOrCreateActiveCart(ctx)
    const added: any[] = []
    const ignored: any[] = []

    for (const raw of incomingItems) {
      const qty = Math.max(1, Math.floor(Number(raw.quantity || 1)))
      const incomingNotes = compactNote(raw.notes || '')
      const product = await resolveProduct(ctx.tenantId, {
        productId: raw.productId,
        productName: raw.productName,
        notes: raw.notes,
        contextText: ctx.currentUserMessage,
      })
      if (!product) {
        ignored.push({ input: raw, reason: 'Produto não encontrado no cardápio ativo.' })
        continue
      }

      // Safety: if a build-your-own product was resolved with NO extras and the current user message
      // carries no ingredient content (e.g. "Sim", "Pode"), skip adding to avoid corrupting an
      // existing cart line (quantity increment with wrong unit price / no additionalCharge).
      if (
        product.isBuildYourOwn &&
        (!product.inferredExtras || product.inferredExtras.length === 0)
      ) {
        const msgTokens = tokenize(ctx.currentUserMessage || '')
        const hasIngredientContent = (product.inferredNotes || '').includes('Pedido:')
          ? false
          : msgTokens.length >= 2
        if (!hasIngredientContent) {
          const existingCandidates = await prisma.whatsAppAiCartItem.findMany({
            where: { cartId: cart.id, productId: product.id },
          })
          if (existingCandidates.length > 0) {
            // Item already in cart — skip silently to avoid corruption
            ignored.push({
              input: raw,
              reason: 'Item montável já no carrinho; confirmação genérica não altera a composição.',
            })
            continue
          }
        }
      }

      // Confirmação: cliente disse algo genérico ("carne") e só existe uma opção no cardápio (ex.: Carne Moída)
      if (product.singleGenericConfirm) {
        const { chunk, extraName } = product.singleGenericConfirm
        return {
          status: 'CLARIFICACAO_NECESSARIA',
          product: product.name,
          ambiguousChunk: chunk,
          singleGenericResolvedName: extraName,
          message: `Quando você diz "${chunk}", aqui a gente usa *${extraName}*. Posso anotar assim?`,
        }
      }

      // Ambiguous extras: the client typed something generic (ex: "carne", "queijo") that matches
      // multiple options. Never guess — ask which they want.
      if (product.ambiguousExtras && product.ambiguousExtras.length > 0) {
        const questions = product.ambiguousExtras
          .map((a) => {
            const opts = a.candidates.map((c) => c.name).join(' ou ')
            return `"${a.chunk}" → ${opts}`
          })
          .join('; ')
        // ambiguousChunk: primeiro chunk ambíguo (usado em aiHandler para substituição na mensagem original)
        const firstAmbiguousChunk = product.ambiguousExtras[0]?.chunk || ''
        return {
          status: 'CLARIFICACAO_NECESSARIA',
          product: product.name,
          ambiguousChunk: firstAmbiguousChunk,
          message: `Preciso de uma informação antes de anotar a ${product.name}: ${questions}. Qual você prefere?`,
        }
      }

      if (isLikelyBeverage(product) && !userExplicitlyAskedForBeverage(ctx.currentUserMessage, ctx.lastOutboundMessage)) {
        ignored.push({
          input: raw,
          reason: 'Bebida ignorada: sem confirmação explícita do cliente nesta etapa.',
        })
        continue
      }
      const finalIncomingNotes = mergeItemNotes(incomingNotes || null, product.inferredNotes || null) || ''

      const existingCandidates = await prisma.whatsAppAiCartItem.findMany({
        where: {
          cartId: cart.id,
          productId: product.id,
        },
        orderBy: { createdAt: 'desc' },
      })
      const existingItem = existingCandidates.find((candidate) =>
        canMergeCartLines(candidate.notes, finalIncomingNotes || null)
      )

      let appliedNotes: string | null = finalIncomingNotes || null
      const addOn = calcBuildYourOwnAdditional(product)
      const finalUnitPrice = Number(product.price) + Number(addOn.additional || 0)
      if (addOn.explanation) {
        appliedNotes = mergeItemNotes(appliedNotes, addOn.explanation)
      }
      if (existingItem) {
        appliedNotes = mergeItemNotes(existingItem.notes, finalIncomingNotes)
        if (addOn.explanation) {
          appliedNotes = mergeItemNotes(appliedNotes, addOn.explanation)
        }
        await prisma.whatsAppAiCartItem.update({
          where: { id: existingItem.id },
          data: {
            quantity: existingItem.quantity + qty,
            notes: appliedNotes,
            unitPrice: finalUnitPrice,
            metadata: {
              source: 'ai',
              mergedAt: new Date().toISOString(),
              mergedFrom: finalIncomingNotes || null,
              buildYourOwn: product.isBuildYourOwn || false,
              inferredExtras: product.inferredExtras || [],
              additionalCharge: addOn.additional || 0,
              additionalChargeReason: addOn.explanation,
            },
          },
        })
      } else {
        await prisma.whatsAppAiCartItem.create({
          data: {
            cartId: cart.id,
            productId: product.id,
            productName: product.name,
            quantity: qty,
            unitPrice: finalUnitPrice,
            notes: finalIncomingNotes || null,
            metadata: {
              source: 'ai',
              buildYourOwn: product.isBuildYourOwn || false,
              inferredExtras: product.inferredExtras || [],
              additionalCharge: addOn.additional || 0,
              additionalChargeReason: addOn.explanation,
            },
          },
        })
      }

      // Texto pré-formatado — a IA usa "priceLine" diretamente sem fazer contas
      const basePrice = Number(product.price)
      const priceLineText = addOn.additional > 0
        ? `R$ ${basePrice.toFixed(2).replace('.', ',')} + R$ ${addOn.additional.toFixed(2).replace('.', ',')} (adicional) = R$ ${finalUnitPrice.toFixed(2).replace('.', ',')}`
        : `R$ ${finalUnitPrice.toFixed(2).replace('.', ',')}`

      added.push({
        productName: product.name,
        quantity: qty,
        priceLine: priceLineText,
        // extrasCharge: usado pelo handler para detectar se houve adicional (não mostrar ao cliente)
        extrasCharge: addOn.additional || 0,
        notes: (finalIncomingNotes || '').replace(/Adicional de montagem.*$/i, '').trim() || null,
      })
    }

    const summary = await buildCartSummary(cart.id)
    return {
      ok: true,
      cartId: cart.id,
      added,
      ignored,
      ...summary,
    }
  }

  if (toolName === 'finalize') {
    const latestCheckoutReady = await prisma.whatsAppAiCart.findFirst({
      where: {
        tenantId: ctx.tenantId,
        sessionId: ctx.sessionId,
        contactId: ctx.contactId,
        status: WhatsAppAiCartStatus.CHECKOUT_READY,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
          select: { productName: true, quantity: true, unitPrice: true, notes: true },
        },
      },
    })

    if (latestCheckoutReady?.checkoutUrl) {
      const subtotal = latestCheckoutReady.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0)
      return {
        ok: true,
        cartId: latestCheckoutReady.id,
        checkoutUrl: latestCheckoutReady.checkoutUrl,
        expiresAt: latestCheckoutReady.expiresAt?.toISOString() || null,
        items: latestCheckoutReady.items.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          notes: item.notes ?? null,
          lineTotal: item.unitPrice * item.quantity,
        })),
        subtotal,
        reusedCheckout: true,
      }
    }

    const cart = await getOrCreateActiveCart(ctx)
    const summary = await buildCartSummary(cart.id)
    if (!summary._internal_items.length) {
      return { ok: false, error: 'Carrinho vazio. Adicione itens antes de finalizar.' }
    }

    const phoneArg = String(args?.customerPhone || '').trim()
    if (phoneArg) {
      const norm = normalizeToBrazilPhoneDigitsForUrl(phoneArg)
      if (norm) {
        await prisma.whatsAppCustomerMemory
          .upsert({
            where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
            create: {
              id: randomUUID(),
              tenantId: ctx.tenantId,
              contactId: ctx.contactId,
              phone: norm,
            },
            update: { phone: norm },
          })
          .catch(() => null)
      }
    }

    const token = randomUUID()
    const checkoutBase = `https://${DOMAINS.MENU}/${ctx.tenantSlug}/checkout?aiCartToken=${token}`
    let checkoutUrl = appendWaQueryParamToUrl(checkoutBase, ctx.contactId)
    if (!checkoutUrl.includes('wa=')) {
      const memPhone = await prisma.whatsAppCustomerMemory.findUnique({
        where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
        select: { phone: true },
      })
      if (memPhone?.phone?.trim()) {
        checkoutUrl = appendWaQueryParamWithDigits(checkoutBase, memPhone.phone)
      }
    }
    const expiresAt = new Date(Date.now() + CHECKOUT_TOKEN_TTL_HOURS * 60 * 60 * 1000)

    await prisma.whatsAppAiCart.update({
      where: { id: cart.id },
      data: {
        status: WhatsAppAiCartStatus.CHECKOUT_READY,
        checkoutToken: token,
        checkoutUrl,
        expiresAt,
        orderSnapshot: {
          customerName: args?.customerName || null,
          customerPhone: args?.customerPhone || null,
          items: summary._internal_items,
          subtotal: summary._internal_subtotal,
        },
      },
    })

    // Salva na memória do cliente após finalização bem-sucedida
    void saveOrderToMemory(ctx, summary._internal_items, summary._internal_subtotal)

    return {
      ok: true,
      cartId: cart.id,
      checkoutUrl,
      expiresAt: expiresAt.toISOString(),
      cartLines: summary.cartLines,
      totalFormatted: summary.totalFormatted,
    }
  }

  // ── get_customer_history ───────────────────────────────────────────────
  if (toolName === 'get_customer_history') {
    const memory = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
    })
    if (!memory) {
      return { hasHistory: false, message: 'Primeira vez que esse cliente interage aqui.' }
    }
    const past = Array.isArray(memory.pastOrders) ? (memory.pastOrders as PastOrder[]) : []
    const prefs = (memory.preferences ?? {}) as CustomerPreferences
    return {
      hasHistory: true,
      orderCount: memory.orderCount,
      lastOrderAt: memory.lastOrderAt?.toISOString() ?? null,
      recentOrders: past.slice(-5),
      preferences: prefs,
    }
  }

  // ── save_preference ────────────────────────────────────────────────────
  if (toolName === 'save_preference') {
    const { type, value } = (args ?? {}) as { type: 'dislike' | 'like' | 'note'; value: string }
    if (!type || !value) return { ok: false, error: 'Parâmetros inválidos.' }

    const memory = await prisma.whatsAppCustomerMemory.upsert({
      where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
      create: { id: randomUUID(), tenantId: ctx.tenantId, contactId: ctx.contactId, preferences: {} },
      update: {},
    })

    const prefs = ((memory.preferences ?? {}) as CustomerPreferences)
    if (type === 'dislike') {
      const list: string[] = prefs.dislikes ?? []
      if (!list.includes(value)) list.push(value)
      prefs.dislikes = list
    } else if (type === 'like') {
      const list: string[] = prefs.favItems ?? []
      if (!list.includes(value)) list.push(value)
      prefs.favItems = list
    } else {
      prefs.customNotes = value
    }

    await prisma.whatsAppCustomerMemory.update({
      where: { id: memory.id },
      data: { preferences: prefs as object },
    })
    return { ok: true, saved: { type, value } }
  }

  // ── get_order_status ───────────────────────────────────────────────────
  if (toolName === 'get_order_status') {
    const parsedArgs = (args ?? {}) as { phoneHint?: string; orderId?: string }
    /** Consulta de status: janelas maiores que o padrão da sessão (96h) / prefs (72h). */
    const WA_STATUS_SESSION_MAX_MS = 30 * 24 * 60 * 60 * 1000
    const WA_STATUS_PREF_MAX_MS = 30 * 24 * 60 * 60 * 1000

    const tenantSettings = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { defaultEstimatedDeliveryMinutes: true },
    })
    const defaultEstimatedDeliveryMinutes = tenantSettings?.defaultEstimatedDeliveryMinutes ?? null

    const orderSelect = {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      total: true,
      createdAt: true,
      type: true,
      deliveryZone: { select: { estimatedTime: true } },
      statusHistory: {
        orderBy: { createdAt: 'asc' as const },
        select: { status: true, createdAt: true },
      },
      items: { select: { quantity: true, product: { select: { name: true } } } },
    }

    if (parsedArgs.orderId?.trim()) {
      const one = await prisma.order.findFirst({
        where: {
          id: parsedArgs.orderId.trim(),
          tenantId: ctx.tenantId,
          status: { not: 'CANCELLED' },
        },
        select: orderSelect,
      })
      if (one) {
        const eta = computeDeliveryEtaForOrder(
          {
            status: String(one.status),
            paymentStatus: String(one.paymentStatus ?? 'pending'),
            type: String(one.type),
            createdAt: one.createdAt,
            deliveryZone: one.deliveryZone,
            statusHistory: one.statusHistory,
          },
          defaultEstimatedDeliveryMinutes
        )
        return {
          found: true,
          defaultEstimatedDeliveryMinutes,
          orders: [
            {
              ...eta,
              number: one.orderNumber,
              status: one.status,
              paymentStatus: one.paymentStatus,
              total: one.total,
              type: one.type,
              createdAt: one.createdAt.toISOString(),
              items: one.items.map((i) => `${i.quantity}x ${i.product?.name ?? '?'}`),
            },
          ],
        }
      }
    }

    const contextForOrderNumber = [ctx.currentUserMessage, ctx.lastOutboundMessage].filter(Boolean).join('\n')
    if (contextForOrderNumber.trim()) {
      const seenOrderNums = new Set<string>()
      for (const num of extractLikelyOrderNumbersFromWaBody(contextForOrderNumber)) {
        if (seenOrderNums.has(num)) continue
        seenOrderNums.add(num)
        for (const on of orderNumberDbLookupVariants(num)) {
          const byNum = await prisma.order.findFirst({
            where: {
              tenantId: ctx.tenantId,
              status: { not: 'CANCELLED' },
              orderNumber: on,
            },
            orderBy: { createdAt: 'desc' },
            select: orderSelect,
          })
          if (byNum) {
            const eta = computeDeliveryEtaForOrder(
              {
                status: String(byNum.status),
                paymentStatus: String(byNum.paymentStatus ?? 'pending'),
                type: String(byNum.type),
                createdAt: byNum.createdAt,
                deliveryZone: byNum.deliveryZone,
                statusHistory: byNum.statusHistory,
              },
              defaultEstimatedDeliveryMinutes
            )
            return {
              found: true,
              defaultEstimatedDeliveryMinutes,
              orders: [
                {
                  ...eta,
                  number: byNum.orderNumber,
                  status: byNum.status,
                  paymentStatus: byNum.paymentStatus,
                  total: byNum.total,
                  type: byNum.type,
                  createdAt: byNum.createdAt.toISOString(),
                  items: byNum.items.map((i) => `${i.quantity}x ${i.product?.name ?? '?'}`),
                },
              ],
            }
          }
        }
      }
    }

    const waMatchVals = await buildOrderWhatsAppMatchValues(
      ctx.tenantId,
      ctx.contactId,
      parsedArgs.phoneHint?.trim() || undefined
    )
    if (waMatchVals.length) {
      const bySourceWa = await prisma.order.findFirst({
        where: {
          tenantId: ctx.tenantId,
          status: { not: 'CANCELLED' },
          sourceWhatsAppContactId: { in: waMatchVals },
        },
        orderBy: { createdAt: 'desc' },
        select: orderSelect,
      })
      if (bySourceWa) {
        const eta = computeDeliveryEtaForOrder(
          {
            status: String(bySourceWa.status),
            paymentStatus: String(bySourceWa.paymentStatus ?? 'pending'),
            type: String(bySourceWa.type),
            createdAt: bySourceWa.createdAt,
            deliveryZone: bySourceWa.deliveryZone,
            statusHistory: bySourceWa.statusHistory,
          },
          defaultEstimatedDeliveryMinutes
        )
        return {
          found: true,
          defaultEstimatedDeliveryMinutes,
          orders: [
            {
              ...eta,
              number: bySourceWa.orderNumber,
              status: bySourceWa.status,
              paymentStatus: bySourceWa.paymentStatus,
              total: bySourceWa.total,
              type: bySourceWa.type,
              createdAt: bySourceWa.createdAt.toISOString(),
              items: bySourceWa.items.map((i) => `${i.quantity}x ${i.product?.name ?? '?'}`),
            },
          ],
        }
      }
    }

    let fromSession = await tryLoadOrderFromWhatsAppSession(
      ctx.tenantId,
      ctx.contactId,
      orderSelect,
      WA_STATUS_SESSION_MAX_MS
    )
    if (!fromSession) {
      const sid = await findLatestOrderIdLinkedToWhatsAppSession(
        ctx.tenantId,
        ctx.contactId,
        parsedArgs.phoneHint?.trim() || undefined
      )
      if (sid) {
        fromSession = await prisma.order.findFirst({
          where: { id: sid, tenantId: ctx.tenantId, status: { not: 'CANCELLED' } },
          select: orderSelect,
        })
      }
    }
    if (fromSession) {
      const eta = computeDeliveryEtaForOrder(
        {
          status: String(fromSession.status),
          paymentStatus: String(fromSession.paymentStatus ?? 'pending'),
          type: String(fromSession.type),
          createdAt: fromSession.createdAt,
          deliveryZone: fromSession.deliveryZone,
          statusHistory: fromSession.statusHistory,
        },
        defaultEstimatedDeliveryMinutes
      )
      return {
        found: true,
        defaultEstimatedDeliveryMinutes,
        orders: [
          {
            ...eta,
            number: fromSession.orderNumber,
            status: fromSession.status,
            paymentStatus: fromSession.paymentStatus,
            total: fromSession.total,
            type: fromSession.type,
            createdAt: fromSession.createdAt.toISOString(),
            items: fromSession.items.map((i) => `${i.quantity}x ${i.product?.name ?? '?'}`),
          },
        ],
      }
    }

    const linkedForPhones = await getAllWhatsAppContactKeysForCustomer(
      ctx.tenantId,
      ctx.contactId,
      parsedArgs.phoneHint?.trim() || undefined
    )
    const memoryContactIds = [...new Set([ctx.contactId, ...linkedForPhones].filter(Boolean))].slice(0, 60)
    const memoryRows = await prisma.whatsAppCustomerMemory.findMany({
      where: { tenantId: ctx.tenantId, contactId: { in: memoryContactIds } },
      select: { phone: true },
    })

    const waConv = await prisma.whatsAppConversation.findUnique({
      where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
      select: { contactPhone: true },
    })

    const allVariants = new Set<string>()
    for (const row of memoryRows) {
      if (row.phone?.trim()) {
        for (const v of buildOrderLookupPhoneVariants(row.phone)) allVariants.add(v)
      }
    }
    const msisdn = getBrazilPhoneDigitsForPublicUrl(ctx.contactId)
    if (msisdn) {
      for (const v of buildOrderLookupPhoneVariants(msisdn)) allVariants.add(v)
    }
    const isLidChat = String(ctx.contactId || '').toLowerCase().includes('@lid')
    const manualStrip = String(ctx.contactId || '').split('@')[0]!.replace(/\D/g, '')
    /** Parte numérica de @lid é ID interno, não telefone — não gerar variantes a partir dela. */
    if (manualStrip.length >= 8 && !isLidChat) {
      for (const v of buildOrderLookupPhoneVariants(manualStrip)) allVariants.add(v)
    }
    if (waConv?.contactPhone?.trim()) {
      const cp = normalizeDigits(waConv.contactPhone)
      if (cp.length >= 10 && cp.length <= 13) {
        for (const v of buildOrderLookupPhoneVariants(waConv.contactPhone)) allVariants.add(v)
      }
    }
    if (parsedArgs.phoneHint?.trim()) {
      for (const v of buildOrderLookupPhoneVariants(parsedArgs.phoneHint)) allVariants.add(v)
    }
    for (const seq of extractPhoneDigitSequencesFromText(ctx.currentUserMessage)) {
      for (const v of buildOrderLookupPhoneVariants(seq)) allVariants.add(v)
    }

    for (const seq of extractPhoneDigitSequencesFromText(ctx.currentUserMessage)) {
      const norm = normalizeToBrazilPhoneDigitsForUrl(seq)
      if (norm) {
        void prisma.whatsAppCustomerMemory
          .upsert({
            where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
            create: {
              id: randomUUID(),
              tenantId: ctx.tenantId,
              contactId: ctx.contactId,
              phone: norm,
            },
            update: { phone: norm },
          })
          .catch(() => null)
        break
      }
    }

    const phoneVariants = [...allVariants].filter((v) => v.length >= 8)

    type IdRow = { id: string }
    const matchedRows =
      phoneVariants.length > 0
        ? await prisma.$queryRaw<IdRow[]>(Prisma.sql`
            SELECT id FROM orders
            WHERE "tenantId" = ${ctx.tenantId}
            AND status != 'CANCELLED'
            AND LENGTH(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g')) >= 8
            AND REGEXP_REPLACE("customerPhone", '[^0-9]', '', 'g') IN (${Prisma.join(
              phoneVariants.map((v) => Prisma.sql`${v}`)
            )})
            ORDER BY
              CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END ASC,
              "createdAt" DESC
            LIMIT 8`)
        : []

    const fetched =
      matchedRows.length > 0
        ? await prisma.order.findMany({
            where: { id: { in: matchedRows.map((r) => r.id) } },
            select: orderSelect,
          })
        : []

    const byId = new Map(fetched.map((o) => [o.id, o]))
    const sortedRecent = matchedRows.map((r) => byId.get(r.id)).filter((x): x is NonNullable<typeof x> => Boolean(x))

    let recent = sortedRecent

    const anyLinkedMemoryPhone = memoryRows.find((m) => m.phone?.trim())?.phone
    if (!recent.length && anyLinkedMemoryPhone?.trim()) {
      const fallback = await fetchLastRealOrderForContact(ctx.tenantId, ctx.contactId)
      if (fallback && fallback.status !== 'CANCELLED') {
        const full = await prisma.order.findFirst({
          where: { id: fallback.id },
          select: orderSelect,
        })
        if (full) recent = [full]
      }
    }

    // Pedido vinculado às notificações / checkout na memória (telefone no pedido pode divergir do JID).
    if (!recent.length) {
      const linkedContactIds = await getAllWhatsAppContactKeysForCustomer(
        ctx.tenantId,
        ctx.contactId,
        parsedArgs.phoneHint?.trim() || undefined
      )
      const orClause: Prisma.WhatsAppCustomerMemoryWhereInput[] = [
        ...new Set([ctx.contactId, ...linkedContactIds].filter(Boolean)).values(),
      ].map((contactId) => ({ contactId }))
      const resolvedMemCid = await resolveMemoryContactId(ctx.tenantId, ctx.contactId)
      if (resolvedMemCid && !linkedContactIds.includes(resolvedMemCid)) {
        orClause.push({ contactId: resolvedMemCid })
      }
      if (phoneVariants.length) {
        orClause.push({ phone: { in: phoneVariants.slice(0, 40) } })
      }
      const memEta = await prisma.whatsAppCustomerMemory.findFirst({
        where: { tenantId: ctx.tenantId, OR: orClause },
        orderBy: { updatedAt: 'desc' },
        select: { preferences: true, pastOrders: true },
      })
      const fromPref = getLastNotifiedOrderIdFromPreferences(memEta?.preferences, WA_STATUS_PREF_MAX_MS)
      const pastArr = Array.isArray(memEta?.pastOrders)
        ? (memEta!.pastOrders as Array<{ orderId?: string }>)
        : []
      const fromPast = pastArr.length ? pastArr[pastArr.length - 1]?.orderId : null
      for (const oid of [fromPref, fromPast].filter((x): x is string => Boolean(x && String(x).trim()))) {
        const full = await prisma.order.findFirst({
          where: { id: oid.trim(), tenantId: ctx.tenantId, status: { not: 'CANCELLED' } },
          select: orderSelect,
        })
        if (full) {
          recent = [full]
          break
        }
      }
    }

    if (!recent.length) {
      const convKeys = await getAllWhatsAppContactKeysForCustomer(
        ctx.tenantId,
        ctx.contactId,
        parsedArgs.phoneHint?.trim() || undefined
      )
      const keyList = convKeys.length ? convKeys : [ctx.contactId]
      const viaOutbound = await tryLoadOrderFromOutboundNotificationBodies(ctx.tenantId, keyList, orderSelect)
      if (viaOutbound) recent = [viaOutbound]
    }

    /**
     * Último recurso: últimos 8 ou 9 dígitos do contato vs final de customerPhone.
     * Não usar RIGHT(..., ${n}) com n parametrizado — no Postgres/Prisma isso quebra a query e derruba o handler.
     */
    if (!recent.length) {
      const localPart = String(ctx.contactId || '').split('@')[0] || ''
      const rawDigits = normalizeDigits(localPart)
      try {
        if (rawDigits.length >= 8) {
          const s8 = rawDigits.slice(-8)
          const s9 = rawDigits.length >= 9 ? rawDigits.slice(-9) : ''
          let suffixRows: IdRow[] = []
          if (s9.length === 9) {
            suffixRows = await prisma.$queryRaw<IdRow[]>(Prisma.sql`
              SELECT id FROM orders
              WHERE "tenantId" = ${ctx.tenantId}
              AND status != 'CANCELLED'
              AND LENGTH(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g')) >= 10
              AND RIGHT(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g'), 9) = ${s9}
              ORDER BY
                CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END ASC,
                "createdAt" DESC
              LIMIT 5
            `)
          }
          if (!suffixRows.length) {
            suffixRows = await prisma.$queryRaw<IdRow[]>(Prisma.sql`
              SELECT id FROM orders
              WHERE "tenantId" = ${ctx.tenantId}
              AND status != 'CANCELLED'
              AND LENGTH(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g')) >= 10
              AND RIGHT(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g'), 8) = ${s8}
              ORDER BY
                CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END ASC,
                "createdAt" DESC
              LIMIT 5
            `)
          }
          if (suffixRows.length) {
            const fetchedSuffix = await prisma.order.findMany({
              where: { id: { in: suffixRows.map((r) => r.id) } },
              select: orderSelect,
            })
            const bySid = new Map(fetchedSuffix.map((o) => [o.id, o]))
            const ordered = suffixRows.map((r) => bySid.get(r.id)).filter((x): x is NonNullable<typeof x> => Boolean(x))
            if (ordered.length) recent = ordered
          }
        }
      } catch (e) {
        console.error('[get_order_status] suffix phone fallback:', e)
      }
    }

    /**
     * Fallback por pontuação: últimos pedidos do tenant vs telefone/source WA/variantes.
     * Cobre customerPhone em formato que o IN exato nunca casa, ou sessão/memória incompleta.
     */
    if (!recent.length) {
      const contactLocalDigits = normalizeDigits(String(ctx.contactId || '').split('@')[0])
      const tail8 = contactLocalDigits.length >= 8 ? contactLocalDigits.slice(-8) : ''
      const tail9 = contactLocalDigits.length >= 9 ? contactLocalDigits.slice(-9) : ''
      const sinceHeuristic = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
      const waSet = new Set(waMatchVals)
      const pv = new Set(phoneVariants)
      const candRows = await prisma.order.findMany({
        where: {
          tenantId: ctx.tenantId,
          status: { not: 'CANCELLED' },
          createdAt: { gte: sinceHeuristic },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          createdAt: true,
          status: true,
          customerPhone: true,
          sourceWhatsAppContactId: true,
        },
      })
      let bestId: string | null = null
      let bestScore = 0
      let bestCreated = 0
      for (const o of candRows) {
        let sc = 0
        if (o.sourceWhatsAppContactId && waSet.has(o.sourceWhatsAppContactId)) sc += 100
        const p = normalizeDigits(o.customerPhone || '')
        if (tail8 && p.length >= 8 && p.slice(-8) === tail8) sc += 92
        if (tail9 && p.length >= 9 && p.slice(-9) === tail9) sc += 93
        for (const v of pv) {
          if (!p || v.length < 8) continue
          if (p === v) {
            sc += 88
            break
          }
          if (p.length >= 8 && v.length >= 8 && p.slice(-8) === v.slice(-8)) {
            sc += 82
            break
          }
        }
        if (o.status !== 'DELIVERED') sc += 5
        const ct = o.createdAt.getTime()
        if (sc >= 75 && (sc > bestScore || (sc === bestScore && ct > bestCreated))) {
          bestScore = sc
          bestId = o.id
          bestCreated = ct
        }
      }
      if (bestId) {
        const full = await prisma.order.findFirst({
          where: { id: bestId, tenantId: ctx.tenantId, status: { not: 'CANCELLED' } },
          select: orderSelect,
        })
        if (full) recent = [full]
      }
    }

    /**
     * Últimos 4 dígitos × janela curta: só quando há exatamente 1 pedido no tenant (evita falso positivo).
     * Ajuda cardápio + cliente que fala só “meu pedido” sem número na mensagem.
     */
    if (!recent.length) {
      const since4 = new Date(Date.now() - 8 * 60 * 60 * 1000)
      const tail4Candidates = new Set<string>()
      const ms4 = getBrazilPhoneDigitsForPublicUrl(ctx.contactId)
      if (ms4 && ms4.length >= 4) tail4Candidates.add(ms4.slice(-4))
      for (const row of memoryRows) {
        const d = normalizeDigits(row.phone || '')
        if (d.length >= 4) tail4Candidates.add(d.slice(-4))
      }
      if (waConv?.contactPhone?.trim()) {
        const d = normalizeDigits(waConv.contactPhone)
        if (d.length >= 4) tail4Candidates.add(d.slice(-4))
      }
      if (parsedArgs.phoneHint?.trim()) {
        const d = normalizeDigits(parsedArgs.phoneHint)
        if (d.length >= 4) tail4Candidates.add(d.slice(-4))
      }
      for (const t4 of tail4Candidates) {
        if (t4.length !== 4 || !/^\d{4}$/.test(t4)) continue
        try {
          const narrow = await prisma.$queryRaw<IdRow[]>(Prisma.sql`
            SELECT id FROM orders
            WHERE "tenantId" = ${ctx.tenantId}
            AND status != 'CANCELLED'
            AND "createdAt" >= ${since4}
            AND LENGTH(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g')) >= 10
            AND RIGHT(REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g'), 4) = ${t4}
            ORDER BY "createdAt" DESC
            LIMIT 4
          `)
          if (narrow.length === 1) {
            const full = await prisma.order.findFirst({
              where: { id: narrow[0]!.id, tenantId: ctx.tenantId, status: { not: 'CANCELLED' } },
              select: orderSelect,
            })
            if (full) {
              recent = [full]
              break
            }
          }
        } catch (e) {
          console.error('[get_order_status] tail4 fallback:', e)
        }
      }
    }

    /** @lid sem dígitos de telefone no JID: se só existe um pedido “ativo” recente no tenant, associa. */
    if (!recent.length && String(ctx.contactId || '').toLowerCase().includes('@lid')) {
      const short = new Date(Date.now() - 12 * 60 * 60 * 1000)
      const activeIds = await prisma.order.findMany({
        where: {
          tenantId: ctx.tenantId,
          createdAt: { gte: short },
          status: { in: ['PREPARING', 'PENDING', 'CONFIRMED', 'READY', 'OUT_FOR_DELIVERY'] },
        },
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: { id: true },
      })
      if (activeIds.length === 1) {
        const full = await prisma.order.findFirst({
          where: { id: activeIds[0].id, tenantId: ctx.tenantId, status: { not: 'CANCELLED' } },
          select: orderSelect,
        })
        if (full) recent = [full]
      }
    }

    if (!recent.length) {
      console.warn(
        '[get_order_status] não encontrou pedido',
        JSON.stringify({
          tenantId: ctx.tenantId,
          contactKind: classifyWhatsAppContactId(ctx.contactId),
          contactRedacted: redactWhatsAppContactIdForLog(ctx.contactId),
        })
      )
      return { found: false }
    }

    return {
      found: true,
      defaultEstimatedDeliveryMinutes,
      orders: recent.slice(0, 3).map((o) => {
        const eta = computeDeliveryEtaForOrder(
          {
            status: String(o.status),
            paymentStatus: String(o.paymentStatus ?? 'pending'),
            type: String(o.type),
            createdAt: o.createdAt,
            deliveryZone: o.deliveryZone,
            statusHistory: o.statusHistory,
          },
          defaultEstimatedDeliveryMinutes
        )
        return {
          ...eta,
          number: o.orderNumber,
          status: o.status,
          paymentStatus: o.paymentStatus,
          total: o.total,
          type: o.type,
          createdAt: o.createdAt.toISOString(),
          items: o.items.map((i) => `${i.quantity}x ${i.product?.name ?? '?'}`),
        }
      }),
    }
  }

  // ── get_loyalty_status ─────────────────────────────────────────────────
  if (toolName === 'get_loyalty_status') {
    const phoneHint = String(args?.phoneHint || '').trim()
    const memory = await prisma.whatsAppCustomerMemory
      .findUnique({
        where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
        select: { phone: true },
      })
      .catch(() => null)

    const candidates = [
      phoneHint,
      memory?.phone || '',
      getBrazilPhoneDigitsForPublicUrl(ctx.contactId) || '',
      normalizeToBrazilPhoneDigitsForUrl(ctx.contactId) || '',
      normalizeDigits(ctx.contactId),
    ]
      .map((v) => normalizeDigits(v))
      .filter((v, idx, arr) => v.length >= 8 && arr.indexOf(v) === idx)

    const phone = candidates[0] || ''
    const wallet = await getCustomerLoyaltyWallet(ctx.tenantId, phone)
    if (!wallet || !wallet.hasAnyProgram) {
      return {
        enabled: false,
        cashbackEnabled: false,
        loyaltyEnabled: false,
        message: 'Esta loja não tem cashback nem cartão fidelidade ativos.',
      }
    }

    const parts: string[] = []
    if (wallet.cashback.enabled) {
      parts.push(
        `Cashback: saldo de R$ ${wallet.cashback.balance.toFixed(2).replace('.', ',')} (${wallet.cashback.percent}% por pedido elegível).`
      )
    }
    if (wallet.loyaltyCard.enabled) {
      if (wallet.loyaltyCard.hasRewardAvailable) {
        parts.push(`Cartão fidelidade: recompensa DISPONÍVEL — ${wallet.loyaltyCard.reward}. Oriente a resgatar em Promos no cardápio ou marcar no checkout.`)
      } else {
        parts.push(
          `Cartão fidelidade: ${wallet.loyaltyCard.progressInCurrentCycle}/${wallet.loyaltyCard.requiredOrders} carimbos. Faltam ${wallet.loyaltyCard.remainingOrders} pedido(s) para: ${wallet.loyaltyCard.reward}.`
        )
      }
    }

    return {
      enabled: true,
      phone: wallet.phone,
      cashback: {
        enabled: wallet.cashback.enabled,
        balance: wallet.cashback.balance,
        percent: wallet.cashback.percent,
        minOrderValue: wallet.cashback.minOrderValue,
      },
      loyaltyCard: {
        enabled: wallet.loyaltyCard.enabled,
        requiredOrders: wallet.loyaltyCard.requiredOrders,
        reward: wallet.loyaltyCard.reward,
        minOrderValue: wallet.loyaltyCard.minOrderValue,
        stamps: wallet.loyaltyCard.stamps,
        progressInCurrentCycle: wallet.loyaltyCard.progressInCurrentCycle,
        remainingOrders: wallet.loyaltyCard.remainingOrders,
        hasRewardAvailable: wallet.loyaltyCard.hasRewardAvailable,
        completedRewards: wallet.loyaltyCard.completedRewards,
      },
      message: parts.join(' '),
    }
  }

  // ── calculate_delivery ─────────────────────────────────────────────────
  if (toolName === 'calculate_delivery') {
    const { neighborhood, city, zipCode } = (args ?? {}) as { neighborhood?: string; city?: string; zipCode?: string }

    const [tenantDelivery, activeCart] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: {
          freeDeliveryMinOrderValue: true,
          deliveryCalculationMode: true,
          storeLatitude: true,
          storeLongitude: true,
        },
      }),
      prisma.whatsAppAiCart.findFirst({
        where: { tenantId: ctx.tenantId, contactId: ctx.contactId, status: 'ACTIVE' },
        include: { items: true },
      }),
    ])
    const cartSubtotal =
      activeCart?.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0) ?? 0
    const freeMin = tenantDelivery?.freeDeliveryMinOrderValue

    const applyFee = (baseFee: number) => {
      const resolved = resolveDeliveryFee({
        orderType: 'DELIVERY',
        subtotal: cartSubtotal,
        baseFee,
        freeDeliveryMinOrderValue: freeMin,
      })
      const promo =
        freeMin != null && freeMin > 0 ? formatFreeDeliveryPromoLabel(freeMin) : ''
      return {
        fee: resolved.fee,
        feeFormatted:
          resolved.waived && baseFee > 0
            ? 'Grátis'
            : `R$ ${resolved.fee.toFixed(2).replace('.', ',')}`,
        deliveryWaived: resolved.waived,
        freeDeliveryPromo: promo || undefined,
        cartSubtotal,
      }
    }

    const rawZones = await prisma.deliveryZone.findMany({
      where: { tenantId: ctx.tenantId, isActive: true },
    })

    if (!rawZones.length) return { available: false, message: 'Esta loja não configurou zonas de entrega.' }

    const { calcDeliveryFee: calcFee } = await import('@/lib/delivery/calculate-delivery')
    type CalcMode = 'NEIGHBORHOOD' | 'RADIUS_STRAIGHT' | 'RADIUS_ROUTE'

    const calcMode = ((tenantDelivery?.deliveryCalculationMode) ?? 'NEIGHBORHOOD') as CalcMode
    const storeCoords =
      tenantDelivery?.storeLatitude != null && tenantDelivery?.storeLongitude != null
        ? { lat: tenantDelivery.storeLatitude, lng: tenantDelivery.storeLongitude }
        : null

    const zoneInputs = rawZones.map((z) => ({
      id: z.id,
      type: z.type as 'NEIGHBORHOOD' | 'RADIUS' | 'CUSTOM',
      name: z.name,
      price: z.price,
      estimatedTime: z.estimatedTime,
      minOrderValue: z.minOrderValue,
      isActive: z.isActive,
      neighborhoods: z.neighborhoods,
      city: z.city,
      state: z.state,
      centerLatitude: z.centerLatitude,
      centerLongitude: z.centerLongitude,
      radiusKm: z.radiusKm,
    }))

    if (neighborhood) {
      const result = await calcFee({
        mode: calcMode,
        zones: zoneInputs,
        storeCoords,
        customerNeighborhood: neighborhood,
        customerCity: city ?? undefined,
        subtotal: cartSubtotal,
        freeDeliveryMinOrderValue: freeMin,
      })

      if (result.found && result.zone) {
        const feeInfo = applyFee(result.zone.price)
        return {
          available: true,
          zone: result.zone.name,
          fee: result.fee,
          feeFormatted: feeInfo.feeFormatted,
          baseFee: result.zone.price,
          deliveryWaived: feeInfo.deliveryWaived,
          freeDeliveryPromo: feeInfo.freeDeliveryPromo,
          cartSubtotal: feeInfo.cartSubtotal,
          estimatedMinutes: result.estimatedMinutes ?? null,
          distanceKm: result.distanceKm ?? null,
        }
      }
    }

    // Retorna todas as zonas disponíveis como fallback
    return {
      available: true,
      zones: rawZones
        .filter((z) => z.type === 'NEIGHBORHOOD')
        .map((z) => {
          const feeInfo = applyFee(z.price)
          return {
            name: z.name,
            fee: feeInfo.fee,
            feeFormatted: feeInfo.feeFormatted,
            baseFee: z.price,
            deliveryWaived: feeInfo.deliveryWaived,
            estimatedMinutes: z.estimatedTime ?? null,
            neighborhoods: z.neighborhoods || [],
          }
        }),
      freeDeliveryPromo:
        freeMin != null && freeMin > 0 ? formatFreeDeliveryPromoLabel(freeMin) : undefined,
      message: 'Não encontrei sua localização. Aqui estão todas as zonas disponíveis.',
    }
  }

  // ── apply_coupon ────────────────────────────────────────────────────────
  if (toolName === 'apply_coupon') {
    const { code } = (args ?? {}) as { code?: string }
    if (!code) return { ok: false, error: 'Informe o código do cupom.' }

    const coupon = await prisma.coupon.findFirst({
      where: {
        tenantId: ctx.tenantId,
        code: { equals: code.trim().toUpperCase() },
        status: 'ACTIVE',
        validFrom: { lte: new Date() },
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
      },
    })

    if (!coupon) return { ok: false, error: `Cupom "${code}" não encontrado ou expirado.` }
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      return { ok: false, error: `Cupom "${code}" atingiu o limite de usos.` }
    }

    const cart = await prisma.whatsAppAiCart.findFirst({
      where: { tenantId: ctx.tenantId, contactId: ctx.contactId, status: 'ACTIVE' },
      include: { items: true },
    })
    const subtotal = cart?.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0) ?? 0

    if (coupon.minOrderValue && subtotal < coupon.minOrderValue) {
      return {
        ok: false,
        error: `Pedido mínimo para esse cupom é R$ ${coupon.minOrderValue.toFixed(2).replace('.', ',')}. Seu carrinho está em R$ ${subtotal.toFixed(2).replace('.', ',')}.`,
      }
    }

    let discount = coupon.type === 'PERCENTAGE' ? subtotal * (coupon.value / 100) : coupon.value
    if (coupon.maxDiscount && discount > coupon.maxDiscount) discount = coupon.maxDiscount

    return {
      ok: true,
      code: coupon.code,
      discountType: coupon.type,
      discountValue: coupon.value,
      discountAmount: discount,
      discountFormatted: `R$ ${discount.toFixed(2).replace('.', ',')}`,
      newTotal: subtotal - discount,
      newTotalFormatted: `R$ ${(subtotal - discount).toFixed(2).replace('.', ',')}`,
      description: coupon.description ?? null,
    }
  }

  // ── get_promotions ──────────────────────────────────────────────────────
  if (toolName === 'get_promotions') {
    const now = new Date()
    const [promotions, discountProducts, tenantPromo] = await Promise.all([
      prisma.promotion.findMany({
        where: {
          tenantId: ctx.tenantId,
          isActive: true,
          startDate: { lte: now },
          endDate: { gte: now },
        },
        select: { name: true, description: true, discountType: true, discountValue: true, endDate: true },
        take: 8,
      }),
      prisma.product.findMany({
        where: {
          tenantId: ctx.tenantId,
          isActive: true,
          OR: [
            { discountPercent: { not: null, gt: 0 } },
            { discountFixedAmount: { not: null, gt: 0 } },
          ],
        },
        select: {
          name: true,
          price: true,
          discountPercent: true,
          catalogDiscountType: true,
          discountFixedAmount: true,
          comparePrice: true,
        },
        orderBy: { order: 'asc' },
        take: 40,
      }).then((rows) =>
        rows
          .filter(
            (p) =>
              p.price > 0 &&
              ((p.discountPercent ?? 0) > 0 || (p.discountFixedAmount ?? 0) > 0)
          )
          .slice(0, 12)
      ),
      prisma.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { freeDeliveryMinOrderValue: true },
      }),
    ])

    const hasCatalogDiscounts = discountProducts.length > 0
    const freeDeliveryLabel =
      tenantPromo?.freeDeliveryMinOrderValue != null && tenantPromo.freeDeliveryMinOrderValue > 0
        ? formatFreeDeliveryPromoLabel(tenantPromo.freeDeliveryMinOrderValue)
        : null

    if (!promotions.length && !hasCatalogDiscounts && !freeDeliveryLabel) {
      return { hasPromotions: false }
    }

    return {
      hasPromotions: true,
      freeDeliveryPromotion: freeDeliveryLabel,
      promotions: promotions.map((p) => ({
        name: p.name,
        description: p.description,
        type: p.discountType,
        value: p.discountValue,
        endsAt: p.endDate?.toISOString() ?? null,
      })),
      catalogDiscountProducts: discountProducts.map((p) => {
        const pct = Math.round(Number(p.discountPercent) || 0)
        const fixed = Number(p.discountFixedAmount) || 0
        const list =
          p.comparePrice != null && p.comparePrice > p.price
            ? p.comparePrice
            : fixed > 0
              ? p.price + fixed
              : pct > 0 && pct < 100
                ? p.price / (1 - pct / 100)
                : p.price
        return {
          name: p.name,
          promoPriceFormatted: `R$ ${Number(p.price).toFixed(2).replace('.', ',')}`,
          listPriceFormatted: `R$ ${Number(list).toFixed(2).replace('.', ',')}`,
          approxDiscountPercent: Math.max(1, pct),
        }
      }),
    }
  }

  return { ok: false, error: `Ferramenta não suportada: ${toolName}` }
}

// ── Helpers de memória ─────────────────────────────────────────────────────

type PastOrder = { date: string; items: Array<{ name: string; qty: number; notes?: string }>; total: number }
type CustomerPreferences = { dislikes?: string[]; favItems?: string[]; customNotes?: string }

async function saveOrderToMemory(
  ctx: ToolContext,
  items: Array<{ productName: string; quantity: number; unitPrice: number; notes?: string | null }>,
  total: number
) {
  try {
    const existing = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
    })
    const past: PastOrder[] = Array.isArray(existing?.pastOrders) ? (existing!.pastOrders as PastOrder[]) : []

    past.push({
      date: new Date().toISOString(),
      items: items.map((i) => ({ name: i.productName, qty: i.quantity, notes: i.notes ?? undefined })),
      total,
    })
    // Mantém os últimos 20 pedidos
    const trimmed = past.slice(-20)

    await prisma.whatsAppCustomerMemory.upsert({
      where: { tenantId_contactId: { tenantId: ctx.tenantId, contactId: ctx.contactId } },
      create: {
        id: randomUUID(),
        tenantId: ctx.tenantId,
        contactId: ctx.contactId,
        pastOrders: trimmed as object[],
        orderCount: 1,
        lastOrderAt: new Date(),
      },
      update: {
        pastOrders: trimmed as object[],
        orderCount: { increment: 1 },
        lastOrderAt: new Date(),
      },
    })
  } catch (e) {
    console.error('[saveOrderToMemory] erro:', e)
  }
}

