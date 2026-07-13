import { isNowWithinOperatingPeriods } from '@/lib/operating-hours/period-encoding'
import { prisma } from '@/lib/prisma/client'
import { getTenantMemoryContext, formatTenantMemoryBlock } from '@/lib/whatsapp/ai/tenantMemory'
import {
  aiToolDefinitionsInfoOnly,
  formatOrderStatusToolResultForCustomer,
  runAiTool,
} from '@/lib/whatsapp/ai/tools'
import { SAAS_AGENT_KNOWLEDGE } from '@/lib/whatsapp/ai/saas-knowledge'
import {
  buildLastOrderSystemPrompt,
  fetchActiveOrderIdForWhatsAppContact,
  fetchLastRealOrderForContact,
  formatOrderItemLineLabel,
  hasRepeatableLastOrder,
  isWhatsAppOrderStillInKitchenPipeline,
  type LastOrderForContact,
} from '@/lib/whatsapp/last-order-context'
import { buildMenuUrlWithBrazilDigits, buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import { buildSessionContactVariants, getAllWhatsAppContactKeysForCustomer } from '@/lib/whatsapp/session-order-link'
import {
  expandContactIdsForWelcomeDetection,
  isProactiveWelcomeMenuInCooldown,
  persistWelcomeBundleSentForToday,
} from '@/lib/whatsapp/first-contact-welcome'
import {
  agentDisplayName,
  agentIntroductionPhrase,
  buildAgentIdentityReply,
  buildAgentPersonalityPromptLines,
  buildBotReactivatedMessage,
  formatMenuLinkForWhatsApp,
  type WhatsAppAgentSettingsFields,
} from '@/lib/whatsapp/agent-settings'
import { recordTenantPanelAttentionSignal } from '@/lib/tenant/panel-attention-signal'
import {
  buildStorePausedCustomerMessage,
  isStorePauseExpired,
} from '@/lib/tenant/store-pause'
import { formatFreeDeliveryPromoLabel } from '@/lib/delivery/resolve-delivery-fee'
import {
  brandFromStorePhrase,
  brandVisitPhrase,
  brandWithArticle,
  normalizeBrandArticlePreposition,
} from '@/lib/menu/brand-article'
import { buildStaffExtraAckMessage, isStaffExtraOrCondimentRequest } from '@/lib/whatsapp/ai/staff-extra-request'
import { isStaffDrinkAddonRequest } from '@/lib/whatsapp/ai/staff-drink-addon'
import { tryCaptureWhatsAppReviewFromInbound } from '@/lib/reviews/whatsapp-review-capture'
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'

type HandleAiMessageInput = {
  tenantId: string
  contactId: string
  userMessage: string
  pushName?: string | null
}

type ChatMsg = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  tool_call_id?: string
  name?: string
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
}

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'
const OPENAI_MODEL_DEFAULT = 'gpt-4o-mini'
const OPENAI_MODEL_SMART = 'gpt-4o'
const MAX_HISTORY_MESSAGES = 12
const MAX_TOOL_ROUNDS = 4
const MENU_INTENT_REGEX = /\b(card[aá]pio|cardapio|menu|cat[aá]logo|catalogo|lista de produtos|ver produtos)\b/i
const DELIVERY_RECEIVED_ACK_REGEX =
  /\b(ja\s*recebi|já\s*recebi|recebi\s*(sim|ok)?|pedido\s*entregue|ja\s*foi\s*entregue|já\s*foi\s*entregue|chegou\s*(sim|ok)?|entregou\s*aqui)\b/i
const OUTBOUND_DELIVERY_STATUS_REGEX =
  /\b(saiu para entrega|a caminho|seu pedido est[aá]\s*a caminho|entregador j[aá] saiu|chega em breve)\b/i
/** Perguntas sobre prazo, atraso ou andamento do pedido — atalho determinístico (sempre consulta o sistema). */
const DELIVERY_ETA_INTENT_REGEX =
  /\b(vai\s*demor|demora|demorar|quanto\s*tempo|q\s*tempo|quanto\s*falta|falta\s*quanto|previs[aã]o|prazo|atras|atrasad|cad[eê]\s*(o|meu)?\s*pedido|onde\s*est[aá]\s*(o|meu)?\s*pedido|status\s*(do)?\s*pedido|quando\s*(chega|sai|entrega)|j[aá]\s*saiu|saiu\s*pr(a|o)|tempo\s*de\s*entrega|tempo\s*(pra|para)\s*entrega|entrega\s*(vai|demora)|cheg(a|ou)\s*(logo|quando)|falta\s*muito|j[aá]\s*est[aá]\s*pronto|pedido\s*n[aã]o\s*(chegou|saiu)|ainda\s*n[aã]o\s*(chegou|saiu))\b/i
const CLOSE_INTENT_REGEX = /\b(pode fechar|pode finalizar|fechar pedido|finalizar pedido|confirmo|confirmar|pode concluir|pode encerrar|sim, pode fechar)\b/i
const ORDER_INTENT_REGEX = /\b(quero|gostaria|me v[eê]|faz|faca|faça|adiciona|adicione|anota|anote|manda|mande|bota|bote|coloca|coloque|inclui|inclua)\b/i
// Pedido implícito sem verbo: "Tapioca de frango, carne e bacon" / "X Premium de Y, Z"
const IMPLICIT_ORDER_REGEX = /^[a-záéíóúâêîôûãõàçüñ\s]+(premium|especial|simples|grande|pequena|dupla|tripla|tradicional)?\s+d[eoa]\s+[a-záéíóúâêîôûãõàçüñ,\s\de]+$/i
const REPEAT_LAST_ORDER_REGEX = /\b(repete o u[lt]imo|repita o u[lt]imo|repetir u[lt]imo|mesmo de ontem|mesmo da ultima vez)\b/i

function resolveMenuPlaceholders(text: string, menuUrl: string): string {
  let t = String(text || '')
  // NBSP / espaços finos que o modelo às vezes cola no placeholder
  t = t.replace(/\u00A0/g, ' ')

  // Markdown com URL vazia: [Cardápio da Loja]() → URL real (comum no WhatsApp)
  t = t.replace(/\[([^\]]+)\]\(\s*\)/g, (_, label: string) => {
    const labelTrim = String(label || '').trim()
    if (!menuUrl) return labelTrim
    if (/card[aá]pio|menu\b/i.test(labelTrim)) {
      return `${labelTrim}: ${menuUrl}`
    }
    return `${labelTrim}: ${menuUrl}`
  })

  if (!menuUrl) return t

  const patterns: RegExp[] = [
    /\[\s*LINK_CARDAPIO\s*\]/gi,
    /\[\s*LINK_DO_CARD[AÁ]PIO\s*\]/gi,
    /\[\s*Link_do(?:\s+|_)card[aá]pio\s*\]/gi,
    /\[\s*LINK\s*CARD[AÁ]PIO\s*\]/gi,
    /\[\s*LINK[-_\s]*DO[-_\s]*CARD[AÁ]PIO\s*\]/gi,
    /\[\s*LINK[-_\s]*CARD[AÁ]PIO\s*\]/gi,
    /\{\{\s*LINK_CARDAPIO\s*\}\}/gi,
    /\{\{\s*LINK_DO_CARD[AÁ]PIO\s*\}\}/gi,
    /\[([^\]]*(?:card[aá]pio|menu)[^\]]*)\]\(\s*LINK[\s_-]*CARD[AÁ]PIO\s*\)/gi,
  ]
  for (const re of patterns) {
    if (re.source.includes('card')) {
      t = t.replace(re, (_, label: string) => {
        const labelTrim = String(label || '').trim()
        return labelTrim ? `${labelTrim}: ${menuUrl}` : menuUrl
      })
    } else {
      t = t.replace(re, menuUrl)
    }
  }
  // Corrige [Cardápio...](url) quando o modelo deixou só o rótulo entre parênteses vazio após replace parcial
  t = t.replace(/\[([^\]]*(?:card[aá]pio|menu)[^\]]*)\]\((?!https?:\/\/)[^)]*\)/gi, (_, label: string) => {
    const labelTrim = String(label || '').trim()
    return `${labelTrim}: ${menuUrl}`
  })
  return t
}

/** URL pública do cardápio com ?wa= (ou dígitos BR na memória do cliente). */
export async function buildPublicMenuUrlForWhatsAppContact(
  tenantId: string,
  tenantSlug: string,
  contactId: string
): Promise<string> {
  let publicMenuUrl = buildMenuUrlWithWhatsAppPhone(tenantSlug, contactId)
  if (!publicMenuUrl.includes('?wa=')) {
    const memPhone = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId } },
      select: { phone: true },
    })
    if (memPhone?.phone?.trim()) {
      publicMenuUrl = buildMenuUrlWithBrazilDigits(tenantSlug, memPhone.phone)
    }
  }
  return publicMenuUrl
}

/** Última linha de defesa antes de enviar ao WhatsApp: troca placeholders de cardápio pela URL real. */
export async function resolveWhatsAppMenuPlaceholdersForOutbound(input: {
  tenantId: string
  tenantSlug: string
  contactId: string
  text: string
}): Promise<string> {
  const raw = String(input.text || '')
  const needsMenuUrl =
    /LINK[\s_-]*CARD|LINK_DO_CARD|\{\{\s*LINK|\[\s*LINK/i.test(raw) ||
    /\[[^\]]+\]\(\s*\)/.test(raw) ||
    /\[([^\]]*(?:card[aá]pio|menu)[^\]]*)\]\([^)]*\)/i.test(raw)

  if (!needsMenuUrl) return raw
  const url = await buildPublicMenuUrlForWhatsAppContact(input.tenantId, input.tenantSlug, input.contactId)
  return resolveMenuPlaceholders(raw, url)
}

/** Interpreta "repetir pedido" com variações comuns (acento, caixa, frases). */
function detectRepeatLastOrderIntent(raw: string): boolean {
  if (REPEAT_LAST_ORDER_REGEX.test(raw)) return true
  const n = normalizeCompare(raw)
  if (!n) return false
  const hasRepet = /\brepet/i.test(raw) || n.includes('repete') || n.includes('repetir') || n.includes('repita')
  const hasOrderContext =
    n.includes('ultimo') ||
    n.includes('ultima') ||
    n.includes('pedido anterior') ||
    n.includes('mesmo pedido') ||
    n.includes('de novo') ||
    n.includes('denovo') ||
    n.includes('mesmo de ontem') ||
    n.includes('copia o pedido') ||
    n.includes('copiar pedido') ||
    n.includes('igual o ultimo') ||
    n.includes('igual ao ultimo')

  if (hasRepet && (hasOrderContext || n.includes('pedido'))) return true
  if (n.includes('mesmo pedido') && (n.includes('de novo') || n.includes('denovo'))) return true
  if (n.includes('pedido anterior') && hasRepet) return true
  if (n === 'repetir' || n === 'repete' || n === 'repita') return true
  return false
}

type RefreshedRepeatLine = {
  quantity: number
  productId: string
  productName: string
  unitPriceForCart: number
  lineTotal: number
  label: string
  notes: string | null
}

async function buildRefreshedRepeatOrderLines(
  tenantId: string,
  order: LastOrderForContact
): Promise<{ lines: RefreshedRepeatLine[]; anyPriceChange: boolean; hadSkippedInactive: boolean }> {
  const productIds = [...new Set(order.items.map((i) => i.productId).filter(Boolean))] as string[]
  const variantIds = new Set<string>()
  const extraIds = new Set<string>()
  for (const it of order.items) {
    for (const v of it.variants || []) {
      if (v.productVariantId) variantIds.add(v.productVariantId)
    }
    for (const e of it.extras || []) {
      if (e.productExtraId) extraIds.add(e.productExtraId)
    }
  }

  const [products, variants, extras] = await Promise.all([
    prisma.product.findMany({
      where: { tenantId, id: { in: productIds } },
      select: { id: true, name: true, price: true, isActive: true },
    }),
    prisma.productVariant.findMany({
      where: { id: { in: [...variantIds] } },
      select: { id: true, productId: true, price: true, isActive: true },
    }),
    prisma.productExtra.findMany({
      where: { id: { in: [...extraIds] } },
      select: { id: true, productId: true, price: true, isActive: true, isOutOfStock: true },
    }),
  ])

  const pmap = new Map(products.map((p) => [p.id, p]))
  const vmap = new Map(variants.map((v) => [v.id, v]))
  const emap = new Map(extras.map((e) => [e.id, e]))

  const lines: RefreshedRepeatLine[] = []
  let anyPriceChange = false
  let hadSkippedInactive = false

  for (const it of order.items) {
    if (!it.productId) continue
    const p = pmap.get(it.productId)
    if (!p || !p.isActive) {
      hadSkippedInactive = true
      continue
    }

    let addV = 0
    for (const v of it.variants || []) {
      if (v.productVariantId) {
        const pv = vmap.get(v.productVariantId)
        if (pv && pv.productId === it.productId && pv.isActive) {
          addV += Number(pv.price)
        } else {
          addV += Number(v.price || 0)
        }
      } else {
        addV += Number(v.price || 0)
      }
    }

    let addE = 0
    for (const e of it.extras || []) {
      if (e.productExtraId) {
        const pe = emap.get(e.productExtraId)
        if (pe && pe.productId === it.productId && pe.isActive && !pe.isOutOfStock) {
          addE += Number(pe.price)
        } else {
          addE += Number(e.price || 0)
        }
      } else {
        addE += Number(e.price || 0)
      }
    }

    const newUnit = Math.round((Number(p.price) + addV + addE) * 100) / 100
    const oldUnit = Math.round(Number(it.unitPrice) * 100) / 100
    if (Math.abs(newUnit - oldUnit) > 0.009) anyPriceChange = true

    const qty = Math.max(1, Number(it.quantity || 1))
    const lineTotal = Math.round(newUnit * qty * 100) / 100

    lines.push({
      quantity: qty,
      productId: it.productId,
      productName: p.name || it.product?.name || 'Item',
      unitPriceForCart: newUnit,
      lineTotal,
      label: formatOrderItemLineLabel(it),
      notes: it.notes?.trim() ? it.notes.trim() : null,
    })
  }

  return { lines, anyPriceChange, hadSkippedInactive }
}
const ADD_TO_UNPAID_ORDER_REGEX = /\b(adiciona|adicione|acrescenta|acrescente|inclui|inclua|bota|bote|coloca|coloque|anota|anote)\b/i

// Separa "Tapioca de frango, carne" → { productName: "Tapioca", notes: "frango, carne" }
// Evita que productName e currentUserMessage sejam idênticos, o que causa duplicação no matchSource
function splitImplicitOrder(msg: string): { productName: string; notes: string | null } {
  const m = msg.match(/^(.+?)\s+d[eoa]\s+(.+)$/i)
  if (!m) return { productName: msg, notes: null }
  return { productName: m[1].trim(), notes: m[2].trim() }
}
// Verbs that mean "add to existing cart" — they should NOT trigger cart rotation when cart is active
const ADD_TO_EXISTING_REGEX = /\b(adiciona|adicione|inclui|inclua|bota|bote|coloca|coloque|anota|anote)\b/i
const SIMPLE_YES_REGEX = /^(sim|isso|isso mesmo|ok|certo|perfeito|pode ser|pode seguir|segue|fechado)[.!]?$/i
const KEEP_AS_IS_REGEX = /^(pode deixar assim|assim mesmo|deixa assim|pode ser assim|ta bom assim|tá bom assim)[.!]?$/i
const CART_DECISION_PROMPT_REGEX = /\b(pedido em aberto|continuar nele|comecar um novo|começar um novo)\b/i
const CART_KEEP_INTENT_REGEX = /\b(continuar|continua|continuo|manter|mesmo pedido|seguir no atual|atual|nele|nesse|esse mesmo|esse|ja tinha|ja tinha esse|o mesmo)\b/i
const CART_NEW_INTENT_REGEX = /\b(novo|novo pedido|comecar novo|começar novo|abandonar|zerar|limpar carrinho|do zero)\b/i
const GREETING_ONLY_REGEX = /^(oi+|ola+|ol[áa]|bom dia|boa tarde|boa noite|e ai|eai|opa|ol[aá],?\s*tudo bem)[!.,\s]*$/i

/** Evita eco: cliente manda só saudação de novo logo após resposta curta do assistente. */
const GREETING_ONLY_REPEAT_WINDOW_MS = 12 * 60 * 1000

function outboundWasAssistantGreetingHelpReply(body: string): boolean {
  const b = String(body || '').trim()
  if (b.length > 320) return false
  return (
    /Em que posso ajudar\?/i.test(b) ||
    /Como posso ajudar agora\?/i.test(b) ||
    /Diga o que precisa — status de pedido/i.test(b) ||
    /Pode mandar direto o que você precisa/i.test(b) ||
    /Quando quiser, é só perguntar sobre pedido/i.test(b) ||
    /Tô aqui\. Me diz o assunto/i.test(b) ||
    /Pode mandar sua dúvida ou o que você precisa/i.test(b) ||
    /Beleza! O que você gostaria/i.test(b) ||
    /Certo! Me diz em uma frase/i.test(b) ||
    /Tô por aqui — fala o assunto/i.test(b) ||
    /Opa! Pode mandar sua dúvida/i.test(b)
  )
}

function pickRandomVariant(options: string[]): string {
  if (!options.length) return ''
  return options[Math.floor(Math.random() * options.length)]!
}
const PENDING_ORDER_PREFIX = 'PENDING_ORDER::'
// Formato: PENDING_CLARIFICATION::<chunk_ambíguo>::<mensagem_original_completa>
const PENDING_CLARIFICATION_PREFIX = 'PENDING_CLARIFICATION::'
// JSON após prefixo: { chunk, resolvedName, originalMessage } — confirmação de genérico único ("carne" → Carne Moída)
const PENDING_SINGLE_GENERIC_PREFIX = 'PENDING_SINGLE_GENERIC::'

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildClarificationSessionSummary(
  ambiguousChunk: string,
  userMessage: string,
  singleGenericResolvedName?: string
) {
  if (singleGenericResolvedName) {
    return `${PENDING_SINGLE_GENERIC_PREFIX}${JSON.stringify({
      chunk: ambiguousChunk,
      resolvedName: singleGenericResolvedName,
      originalMessage: userMessage.trim(),
    })}`
  }
  return `${PENDING_CLARIFICATION_PREFIX}${ambiguousChunk}::${userMessage.trim()}`
}
const TRANSITION_PATTERNS = [
  /vou registrar isso e ja te pergunto[^.!?]*[.!?]?/gi,
  /vou registrar isso e já te pergunto[^.!?]*[.!?]?/gi,
  /vou anotar aqui[.!?]?/gi,
  /um instante[.!?]?/gi,
  /ja te pergunto[.!?]?/gi,
  /já te pergunto[.!?]?/gi,
]

const FEMALE_NAMES = new Set([
  'maria', 'ana', 'carla', 'juliana', 'patricia', 'fernanda', 'amanda', 'beatriz', 'camila', 'leticia', 'alessandra',
  'ana', 'bianca', 'bruna', 'claudia', 'cristina', 'daniela', 'debora', 'elaine', 'elisa', 'erica', 'fabiana',
  'flavia', 'gabriela', 'giovana', 'helena', 'isabela', 'jessica', 'joana', 'josiane', 'julia', 'karen', 'larissa',
  'laura', 'luana', 'luisa', 'mariana', 'marina', 'michelle', 'milena', 'monique', 'natalia', 'nathalia', 'nicole',
  'priscila', 'raquel', 'renata', 'roberta', 'rosana', 'sabrina', 'sandra', 'simone', 'stephanie', 'sueli',
  'tamara', 'tatiana', 'thalita', 'thais', 'vanessa', 'veronica', 'vitoria', 'viviane',
])
const MALE_NAMES = new Set([
  'joao', 'pedro', 'rodolfo', 'jose', 'antonio', 'carlos', 'lucas', 'gabriel', 'rafael', 'thiago', 'bruno',
  'adriano', 'alexandre', 'allan', 'anderson', 'andre', 'caio', 'daniel', 'diego', 'douglas', 'eduardo',
  'erick', 'fabio', 'felipe', 'fernando', 'flavio', 'frederico', 'gustavo', 'henrique', 'hugo', 'igor',
  'joao', 'jorge', 'julio', 'leandro', 'leonardo', 'luiz', 'marcelo', 'marcio', 'marcos', 'matheus',
  'mauricio', 'miguel', 'paulo', 'renan', 'renato', 'ricardo', 'roberto', 'rodrigo', 'rogerio', 'samuel',
  'sergio', 'victor', 'vinicius', 'vitor', 'wagner', 'wanderson', 'wellington', 'william',
])

// Common female name suffixes as fallback heuristic
const FEMALE_SUFFIXES = ['inha', 'ana', 'ela', 'ila', 'ina', 'isa', 'issa', 'ita', 'iva', 'ona']
const MALE_SUFFIXES = ['son', 'ton', 'on', 'inho', 'aldo', 'ardo', 'erto', 'ildo']

function formatMoney(value: number): string {
  return Number(value || 0).toFixed(2).replace('.', ',')
}

function buildPublicMenuOrderOnlyReply(input: {
  storeName: string
  publicMenuUrl: string
  preamble?: string
  referenceBlock?: string
}): string {
  const preamble =
    input.preamble?.trim() ||
    pickVariant(input.storeName, [
      `Por aqui eu tiro dúvidas sobre produtos, preços, entrega e status do pedido.\n\nPara *montar e finalizar pedidos*, use o cardápio digital — os pedidos são feitos exclusivamente por lá:`,
      `Os pedidos da *${input.storeName}* são feitos *somente* pelo cardápio digital.\n\nPosso ajudar com dúvidas; para pedir, acesse:`,
      `Não anotamos pedido pelo WhatsApp — assim evitamos erro na montagem.\n\nFaça seu pedido no cardápio digital:`,
    ])
  const ref = input.referenceBlock ? `\n\n${input.referenceBlock}` : ''
  return `${preamble}\n${input.publicMenuUrl}${ref}\n\nSe tiver dúvida sobre algum item antes de pedir, é só perguntar.`
}

async function abandonWhatsAppAiActiveCarts(tenantId: string, contactId: string, sessionId: string) {
  await prisma.whatsAppAiCart.updateMany({
    where: { tenantId, contactId, sessionId, status: 'ACTIVE' },
    data: { status: 'ABANDONED' },
  })
}

function normalizeNameToken(value: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
}

/** Returns 'M', 'F', or 'N' (neutral) based on pushName heuristics */
export function detectUserGender(pushName?: string | null): 'M' | 'F' | 'N' {
  const first = String(pushName || '').trim().split(/\s+/)[0] || ''
  const token = normalizeNameToken(first)
  if (!token) return 'N'
  if (FEMALE_NAMES.has(token)) return 'F'
  if (MALE_NAMES.has(token)) return 'M'
  // Suffix heuristics as fallback
  if (FEMALE_SUFFIXES.some((s) => token.endsWith(s))) return 'F'
  if (MALE_SUFFIXES.some((s) => token.endsWith(s))) return 'M'
  return 'N'
}

export function getHonorificByPushName(pushName?: string | null): 'Patrão' | 'Patroa' | 'Chefia' {
  const gender = detectUserGender(pushName)
  if (gender === 'F') return 'Patroa'
  if (gender === 'M') return 'Patrão'
  return 'Chefia'
}

function readBusinessRules(): string {
  const parts: string[] = []
  // Priority: MASTER_BRAIN → REGRAS → linguagem → memória (expectativas) → manual operacional
  const docs = [
    'docs/ai/MASTER_BRAIN.md',
    'docs/ai/REGRAS_NEGOCIO.md',
    'docs/ai/LINGUAGEM_CLIENTE_WHATSAPP.md',
    'docs/ai/MEMORIA_E_APRENDIZADO.md',
    'docs/ai/MANUAL_ATENDIMENTO_DELIVERY.md',
  ]
  for (const docPath of docs) {
    try {
      const full = path.join(process.cwd(), docPath)
      if (fs.existsSync(full)) parts.push(fs.readFileSync(full, 'utf8'))
    } catch { /* ignore */ }
  }
  if (parts.length > 0) return parts.join('\n\n---\n\n')
  return SAAS_AGENT_KNOWLEDGE
}

function getBrazilTimeGreeting(): { greeting: 'Bom dia' | 'Boa tarde' | 'Boa noite'; hour: number } {
  const formatter = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    hour12: false,
  })
  const hour = Number(formatter.format(new Date()))
  if (hour >= 5 && hour < 12) return { greeting: 'Bom dia', hour }
  if (hour >= 12 && hour < 18) return { greeting: 'Boa tarde', hour }
  return { greeting: 'Boa noite', hour }
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function hasQuestion(text: string): boolean {
  return /\?/.test(text)
}

function normalizeCompare(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Pergunta se a loja tem / vende / serve algo concreto do cardápio (não é status de pedido nem promo genérica). */
function looksLikeCatalogExistenceQuestion(raw: string): boolean {
  const t = String(raw || '').trim()
  if (t.length < 6 || t.length > 500) return false
  if (/\b(promo(ç|c)[aã]o|desconto|cupom|oferta|cashback|fidelidade|carimbo|brinde|recompensa|rastreio)\b/i.test(t)) return false
  if (DELIVERY_ETA_INTENT_REGEX.test(t)) return false
  if (/^[\s,.\d]*$/.test(t)) return false
  return /\b(tem|têm|tem como|existe|vend(e|em)|faz(em)?|serve(m)?|traz(em)?|dispon[ií]vel|d[áa]\s+(pra|para)|da\s+pra|por[çc](aã|ao)|porcao|recheios?|sabores?|bebidas?|refrigerantes?|sucos?|adicional|extras?\b|opcional|ingredientes?|composi[çc][aã]o|acompanha|inclui|o que vem|oque vem|vem (no|na|nos|nas|com)|do que [ée] feito|com ou sem|separad|agrupad|a parte|à parte|por unidade|s[óo] o|s[óo] a)\b/i.test(
    t
  )
}

/** Limpa a pergunta para buscar no cardápio (produto/extra). */
function extractCatalogSearchQuery(raw: string): string {
  let n = normalizeCompare(raw)
  const noise = [
    'voce',
    'voces',
    'vc',
    'vcs',
    'por favor',
    'pfv',
    'pf',
    'gostaria',
    'queria',
    'sabe me dizer',
    'sabe dizer',
    'queria saber',
    'me fala',
    'me diz',
    'pode me dizer',
    'tem como',
    'da pra',
    'dá pra',
    'da para',
    'dá para',
    'por gentileza',
    'no cardapio',
    'no cardápio',
    'no menu',
    'pra mim',
    'poderia',
    'so pra saber',
    'só pra saber',
    'so pra confirmar',
    'só pra confirmar',
    'tem',
    'têm',
    'existe',
    'o que vem',
    'oque vem',
    'vem no',
    'vem na',
    'vem nos',
    'vem nas',
    'do que e feito',
    'do que é feito',
    'quais recheios',
    'qual recheio',
    'quais bebidas',
    'qual bebida',
    'quais refrigerantes',
    'qual refrigerante',
    'quais extras',
    'qual extra',
    'ingredientes',
    'composicao',
    'composição',
    'alguma',
    'algum',
    'algumas',
    'alguns',
    'porcao',
    'porção',
    'porções',
    'porcoes',
    'separada',
    'separado',
    'separados',
    'copo',
    'unidade',
    'quero saber',
    'gostaria de saber',
  ]
  for (const w of noise) {
    n = n.replace(new RegExp(`\\b${w.replace(/\s+/g, '\\s+')}\\b`, 'gi'), ' ')
  }
  n = n.replace(/\?/g, ' ').replace(/\s+/g, ' ').trim()
  if (n.length > 120) n = n.slice(0, 120)
  return n
}

/** Palavras ofensivas comuns (já sem acento, como normalizeCompare). */
const PROFANITY_TOKEN_SET = new Set([
  'buceta', 'caralho', 'caralhao', 'cuzao', 'cu', 'desgraca', 'escroto', 'escrota', 'estupido', 'estupida', 'fdp',
  'filhadaputa', 'idiota', 'imbecil', 'merda', 'nojento', 'nojenta', 'otario', 'pqp', 'porra', 'puta', 'puto',
  'retardado', 'retardada', 'safada', 'safado', 'trouxa', 'vagabunda', 'vagabundo', 'viado', 'viadinho', 'vsf', 'vtnc',
  'bosta', 'cuzona',
])

const PROFANITY_PHRASES = ['filho da puta', 'puta que pariu', 'pau no cu', 'vai se foder', 'vai tomar no cu']

function containsProfaneLanguage(raw: string): boolean {
  const n = normalizeCompare(raw)
  if (!n) return false
  for (const phrase of PROFANITY_PHRASES) {
    if (n.includes(phrase)) return true
  }
  const words = n.split(/\s+/).filter(Boolean)
  for (const w of words) {
    if (w.length >= 3 && PROFANITY_TOKEN_SET.has(w)) return true
  }
  return false
}

/** Ecoa Bom dia / Boa tarde / Boa noite / Olá conforme o que o cliente escreveu. */
function echoSalutationFromUser(userMessage: string): string {
  const n = normalizeCompare(userMessage)
  if (/\bbom dia\b/.test(n)) return 'Bom dia'
  if (/\bboa tarde\b/.test(n)) return 'Boa tarde'
  if (/\bboa noite\b/.test(n)) return 'Boa noite'
  if (/^(oi|ola|opa)\b/.test(n) || n === 'oi' || n === 'ola' || n === 'opa' || /^e a[ií]\b/.test(n)) return 'Olá'
  if (/\btudo bem\b/.test(n)) return getBrazilTimeGreeting().greeting
  return getBrazilTimeGreeting().greeting
}

async function buildGreetingOnlySmartReply(input: {
  userMessage: string
  tenantId: string
  contactId: string
  slug: string
  storeName: string
  publicMenuUrl: string
  menuAlreadySent: boolean
  agentSettings: WhatsAppAgentSettingsFields
  /** Troca a variante quando o cliente repete a mesma saudação (ex.: vários "Boa tarde"). */
  conversationTurnSalt: number
}): Promise<string> {
  const { userMessage, storeName, publicMenuUrl, menuAlreadySent, conversationTurnSalt, agentSettings } = input
  const open = echoSalutationFromUser(userMessage)

  if (menuAlreadySent) {
    return pickVariant(`${input.contactId}:${normalizeCompare(userMessage)}:${conversationTurnSalt}`, [
      `${open}! Em que posso ajudar? Posso falar sobre horários, entrega, formas de pagamento ou o que temos no cardápio.`,
      `${open}! Diga o que precisa — status de pedido, dúvida sobre o cardápio ou endereço da loja.`,
      `${open}! Como posso ajudar agora?`,
    ])
  }

  const intro = agentIntroductionPhrase(
    agentSettings.whatsappAgentName ?? '',
    storeName,
    agentSettings.brandArticlePreposition
  )
  const menuLine = formatMenuLinkForWhatsApp(publicMenuUrl, agentSettings)
  return `${open}! ${intro}.\n\nPosso tirar dúvidas por aqui.\n\n${menuLine}`
}

function pickVariant(seed: string, options: string[]): string {
  if (!options.length) return ''
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  const idx = Math.abs(hash) % options.length
  return options[idx]
}

function buildDeterministicCartSummary(
  items: Array<{ productName: string; quantity: number; unitPrice: number }>,
  options?: { askToClose?: boolean }
): string {
  const lines = items.map((item) => `• ${item.quantity}x ${item.productName} - R$ ${formatMoney(item.unitPrice * item.quantity)}`)
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const tail = options?.askToClose ? '\n\nPosso fechar?' : ''
  return `Então ficou assim:\n${lines.join('\n')}\n\nTotal: R$ ${formatMoney(total)}${tail}`
}

function isClosingStyleMessage(text: string): boolean {
  return /(posso fechar|entao ficou assim|então ficou assim|resumo do pedido|fechar pedido|total: r\$)/i.test(text)
}

function messageMentionsUnknownCartItem(
  text: string,
  cartItems: Array<{ productName: string }>
): boolean {
  const normalizedText = normalizeCompare(text)
  const known = cartItems.map((item) => normalizeCompare(item.productName)).filter(Boolean)
  if (!known.length) return false

  // Heurística: detecta linhas de item no texto (•, -, 1x) e verifica se cada linha casa com algum item do carrinho.
  const candidateLines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /(^[•\-]\s)|(\d+\s*x\s*)/i.test(line))

  if (!candidateLines.length) return false
  for (const line of candidateLines) {
    const n = normalizeCompare(line)
    const isKnown = known.some((k) => n.includes(k) || k.includes(n))
    if (!isKnown) return true
  }
  return false
}

function shouldRotateActiveCart(inputMessage: string, lastOutbound?: string | null, activeCartUpdatedAt?: Date | null): boolean {
  const msg = String(inputMessage || '')
  const outbound = String(lastOutbound || '')
  // "adicione", "inclua", "bota" etc. are modifying the EXISTING cart, not starting a new order.
  // Only "quero", "gostaria", "me vê" truly indicate a potential new order intent.
  if (ADD_TO_EXISTING_REGEX.test(msg)) return false
  const looksLikeNewOrder = ORDER_INTENT_REGEX.test(msg) && !MENU_INTENT_REGEX.test(msg) && !CLOSE_INTENT_REGEX.test(msg)
  const lastStepWasClosing = /(posso fechar|checkout|confirmar endereco|confirmar endereço)/i.test(outbound)
  const staleMinutes =
    activeCartUpdatedAt ? (Date.now() - new Date(activeCartUpdatedAt).getTime()) / 60000 : 0
  const staleCart = staleMinutes >= 10
  return looksLikeNewOrder && (lastStepWasClosing || staleCart)
}

function buildActiveCartQuestion(items: Array<{ productName: string; quantity: number; unitPrice: number }>): string {
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const shortList = items
    .slice(0, 2)
    .map((item) => `${item.quantity}x ${item.productName}`)
    .join(', ')
  const suffix = items.length > 2 ? ` +${items.length - 2} item(ns)` : ''
  return (
    `Vi que você já tinha um pedido em aberto (${shortList}${suffix}, total parcial R$ ${formatMoney(total)}). ` +
    `Quer continuar nele ou começar um novo?`
  )
}

function removeMenuLinkIfNotRequested(text: string): string {
  const raw = String(text || '')
    .replace(/https?:\/\/menu\.idelivery\.app\/[^\s)]+/gi, '')
    .trim()
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !/(^card[aá]pio\s*(digital|com fotos)?\s*:)|(^para montar um novo pedido.*card[aá]pio)|(^pedido novo.*card[aá]pio)/i.test(
          line
        )
    )
  return normalizeWhitespace(lines.join('\n'))
}

function containsPlaceholderCheckoutLink(text: string): boolean {
  const raw = String(text || '')
  return /\[[^\]]+\]\(\s*\)/i.test(raw) || /\bfinalizar pedido\b/i.test(raw) && !/https?:\/\//i.test(raw)
}

function normalizePhoneDigits(value: string): string {
  return String(value || '').replace(/\D/g, '')
}

function extractDesiredQuantity(text: string): number {
  const m = String(text || '').match(/\b(\d{1,2})\b/)
  if (!m) return 1
  const q = Number(m[1])
  if (!Number.isFinite(q)) return 1
  return Math.max(1, Math.min(20, Math.floor(q)))
}

function extractPendingOrder(summary: string | null | undefined): string | null {
  const s = String(summary || '')
  if (!s.startsWith(PENDING_ORDER_PREFIX)) return null
  const payload = s.slice(PENDING_ORDER_PREFIX.length).trim()
  return payload || null
}

function enforceSingleTurnReply(text: string): string {
  let sanitized = String(text || '')
  for (const pattern of TRANSITION_PATTERNS) {
    sanitized = sanitized.replace(pattern, '')
  }
  sanitized = normalizeWhitespace(sanitized)

  if (!sanitized) {
    return 'Perfeito! Pedido anotado. Quer que eu já feche seu pedido?'
  }

  // Se IA respondeu só com "anotei" sem avançar, forçamos próximo passo no mesmo turno.
  const looksLikeOnlyAck =
    /(anotad|entendi|beleza|perfeito|ok|certo)/i.test(sanitized) &&
    !hasQuestion(sanitized)

  const alreadyInCheckoutFlow =
    /(checkout|confirmar seu endereco|confirmar seu endereço|como prefere pagar|link abaixo|pedido anotado)/i.test(sanitized)

  if (looksLikeOnlyAck && !alreadyInCheckoutFlow) {
    return `${sanitized}\n\nQuer que eu já feche seu pedido?`
  }

  return sanitized
}

async function buildDynamicContext(tenantId: string, contactId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      brandArticlePreposition: true,
      slug: true,
      status: true,
      storePaused: true,
      storePausedUntil: true,
      freeDeliveryMinOrderValue: true,
      whatsappEnabled: true,
      whatsappBotActive: true,
      whatsappAgentName: true,
      whatsappAgentAvatar: true,
      whatsappAgentPersonality: true,
      whatsappEmojiUsage: true,
      whatsappObjectivePersonality: true,
      whatsappAudioResponses: true,
      whatsappMenuLinkAsButton: true,
      whatsappAdvancedPersonality: true,
      whatsappAdvancedPersonalityText: true,
      reviewWhatsappFollowUpEnabled: true,
      directPixKey: true,
      paymentMode: true,
      manualPixSendKeyViaWhatsApp: true,
      operatingHours: {
        select: {
          dayOfWeek: true,
          isOpen: true,
          openTime: true,
          closeTime: true,
        },
        orderBy: { dayOfWeek: 'asc' },
      },
    },
  })
  if (!tenant) throw new Error('Tenant não encontrado para IA WhatsApp.')

  const products = await prisma.product.findMany({
    where: { tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      description: true,
      price: true,
      category: { select: { name: true } },
    },
    orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
    take: 800,
  })

  const history = await prisma.whatsAppMessage.findMany({
    where: { tenantId, conversation: { contactId } },
    select: { direction: true, body: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: MAX_HISTORY_MESSAGES,
  })

  const menuSnapshot = products.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    category: p.category?.name || null,
    description: p.description || null,
  }))

  const phrasebook = await prisma.tenantAiPhrasebook.findMany({
    where: { tenantId },
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    take: 100,
    select: { intent: true, label: true, synonyms: true },
  })

  const tenantMemory = await getTenantMemoryContext(tenantId)

  return {
    tenant,
    history: history.reverse(),
    menuSnapshot,
    phrasebook,
    tenantMemory,
  }
}

type ConversationState = 'DESCOBERTA' | 'ATENDIMENTO'

function detectConversationState(
  _history: Array<{ direction: string; body: string }>,
  _activeCartItems: Array<{ productName: string }>,
  _lastOutbound?: string | null
): ConversationState {
  return 'ATENDIMENTO'
}

const DAY_OF_WEEK_MAP: Record<number, string> = {
  0: 'SUNDAY',
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
}

const PT_WEEKDAY_LONG: Record<string, string> = {
  MONDAY: 'segunda-feira',
  TUESDAY: 'terça-feira',
  WEDNESDAY: 'quarta-feira',
  THURSDAY: 'quinta-feira',
  FRIDAY: 'sexta-feira',
  SATURDAY: 'sábado',
  SUNDAY: 'domingo',
}

/** Dia da semana JS (0=domingo) conforme calendário em America/Sao_Paulo. */
function getBrazilTodayJsWeekday(): number {
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const [yy, mm, dd] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(yy, mm - 1, dd, 12, 0, 0)).getUTCDay()
}

/** Minutos desde meia-noite no fuso America/Sao_Paulo. */
function getBrazilNowMinutesFromMidnight(): number {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return h * 60 + m
}

function timeStringToMinutes(t: string | null | undefined): number | null {
  if (!t) return null
  const [hh, mm] = t.split(':').map(Number)
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null
  return hh * 60 + mm
}

function formatOpenTimePortuguese(openTime: string): string {
  const [h, m] = openTime.split(':').map(Number)
  if (!Number.isFinite(h)) return openTime.trim()
  if (!m || m === 0) return `${h}h`
  return `${h}h${String(m).padStart(2, '0')}`
}

/**
 * Próxima abertura para o cliente (hoje ou outro dia), em frases curtas.
 * Ex.: "Abrimos hoje às 18h30." / "Abrimos na quinta-feira, às 11h."
 */
export function computeNextOpeningPortuguese(
  operatingHours: Array<{ dayOfWeek: string; isOpen: boolean; openTime: string | null; closeTime: string | null }>
): string | null {
  if (!operatingHours.length) return null
  const todayJs = getBrazilTodayJsWeekday()
  const nowMin = getBrazilNowMinutesFromMidnight()

  for (let delta = 0; delta < 7; delta++) {
    const jsDay = (todayJs + delta) % 7
    const prismaDay = DAY_OF_WEEK_MAP[jsDay]
    const oh = operatingHours.find((o) => o.dayOfWeek === prismaDay)
    if (!oh?.isOpen || !oh.openTime || !oh.closeTime) continue

    const opens = String(oh.openTime)
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean)
    const closes = String(oh.closeTime)
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean)
    const slotCount = Math.min(opens.length, closes.length)

    for (let i = 0; i < slotCount; i++) {
      const openMin = timeStringToMinutes(opens[i])
      const closeMin = timeStringToMinutes(closes[i])
      if (openMin == null || closeMin == null) continue

      if (delta === 0) {
        if (nowMin < openMin) {
          return `Abrimos hoje às ${formatOpenTimePortuguese(opens[i])}.`
        }
        if (nowMin >= openMin && nowMin < closeMin) {
          return null
        }
        continue
      }

      const dayPt = PT_WEEKDAY_LONG[prismaDay] || prismaDay.toLowerCase()
      return `Abrimos na ${dayPt}, às ${formatOpenTimePortuguese(opens[i])}.`
    }
  }
  return null
}

export function isStoreOpenNow(operatingHours: Array<{ dayOfWeek: string; isOpen: boolean; openTime: string | null; closeTime: string | null }>): boolean {
  try {
    const dayKey = DAY_OF_WEEK_MAP[getBrazilTodayJsWeekday()]
    const todayHours = operatingHours.find((oh) => oh.dayOfWeek === dayKey)
    if (!todayHours?.isOpen || !todayHours.openTime || !todayHours.closeTime) return false
    return isNowWithinOperatingPeriods(todayHours.openTime, todayHours.closeTime, getBrazilNowMinutesFromMidnight())
  } catch {
    return true
  }
}

function buildSystemPrompt(
  context: Awaited<ReturnType<typeof buildDynamicContext>>,
  opts?: {
    conversationState?: ConversationState
    cartItems?: Array<{ productName: string; quantity: number; unitPrice: number }>
    /** Link do cardápio com ?wa= para o cliente abrir no celular com número reconhecido */
    publicMenuUrl?: string
  }
) {
  const storeName = context.tenant.name
  const brandPrep = normalizeBrandArticlePreposition(context.tenant.brandArticlePreposition)
  const brandSpeechHint = brandVisitPhrase(storeName, brandPrep)
  const menuLines = context.menuSnapshot.map((p) =>
    JSON.stringify({
      id: p.id,
      name: p.name,
      price: p.price,
      c: p.category,
    })
  )
  let menuDataString = menuLines.join('\n')
  const MAX_MENU_SNAPSHOT_CHARS = 120_000
  if (menuDataString.length > MAX_MENU_SNAPSHOT_CHARS) {
    const approx = Math.max(80, Math.floor((MAX_MENU_SNAPSHOT_CHARS * menuLines.length) / menuDataString.length) - 8)
    menuDataString =
      menuLines.slice(0, approx).join('\n') +
      `\n\n[LISTA_TRUNCADA: ${context.menuSnapshot.length} itens ativos no total — para dúvidas específicas use get_menu com query ou a consulta automática ao cardápio neste turno]`
  }
  const businessRules = readBusinessRules()
  const cardapioUrl = opts?.publicMenuUrl ?? `https://menu.idelivery.app/${context.tenant.slug}`
  const brazilNow = getBrazilTimeGreeting()
  const storeHours = context.tenant.operatingHours
    .map((h) => `${h.dayOfWeek}:${!h.isOpen ? 'fechado' : `${h.openTime}-${h.closeTime}`}`)
    .join(' | ')
  const storeOpenNow = isStoreOpenNow(context.tenant.operatingHours)
  const storeStatusText = storeOpenNow ? 'ABERTA agora' : 'FECHADA agora'
  const nextOpeningPt = computeNextOpeningPortuguese(context.tenant.operatingHours)
  const freeDeliveryPromo =
    context.tenant.freeDeliveryMinOrderValue != null && context.tenant.freeDeliveryMinOrderValue > 0
      ? formatFreeDeliveryPromoLabel(context.tenant.freeDeliveryMinOrderValue)
      : ''
  const closedStoreMandatoryBlock = !storeOpenNow
    ? [
        '=== LOJA FECHADA — OBRIGATÓRIO NO WHATSAPP ===',
        'Enquanto STATUS DA LOJA for FECHADA, em toda mensagem ao cliente você DEVE:',
        '1) Dizer claramente que a loja está fechada no momento.',
        `2) Na mesma resposta, informar quando será a próxima abertura, usando obrigatoriamente os dia e horário abaixo (pode redigir com naturalidade, mas NÃO omita, NÃO contradiga e NÃO invente outro horário): ${
          nextOpeningPt
            ? `"${nextOpeningPt}"`
            : '"Não há próximo horário de abertura cadastrado no sistema — peça desculpas e sugira tentar mais tarde ou aguardar a loja."'
        }`,
        '3) Se a próxima abertura for em outro dia (não hoje), cite o dia da semana por extenso em português (ex.: quinta-feira, sexta-feira), como indicado acima.',
        '4) Não aceitar pedido novo pelo WhatsApp; oriente o cliente ao cardápio digital quando reabrir. Respostas gerais curtas só depois de cumprir 1–3.',
      ].join('\n')
    : ''
  const convState = opts?.conversationState || 'ATENDIMENTO'

  const phrasebookBlock =
    context.phrasebook && context.phrasebook.length > 0
      ? [
          '=== PHRASEBOOK DESTA LOJA (sinônimos e jeitos locais) ===',
          'Use para interpretar intenção quando o cliente falar assim. Preços e itens reais continuam sempre nas ferramentas e no menuData.',
          ...context.phrasebook.map(
            (e) => `[${e.intent}] ${e.label}: ${e.synonyms.join(', ')}`
          ),
        ].join('\n')
      : ''

  const memoryBlock = context.tenantMemory
    ? formatTenantMemoryBlock(context.tenantMemory)
    : ''

  const agentPersonalityBlock = buildAgentPersonalityPromptLines(context.tenant, storeName).join('\n')
  const agentName = agentDisplayName(context.tenant.whatsappAgentName, storeName)
  const agentIntro = agentIntroductionPhrase(
    context.tenant.whatsappAgentName ?? '',
    storeName,
    brandPrep
  )
  const agentIdentityReply = buildAgentIdentityReply(
    context.tenant.whatsappAgentName ?? '',
    storeName,
    brandPrep
  )
  const agentOfStore = brandFromStorePhrase(storeName, brandPrep)

  return [
    '=== CONSTITUIÇÃO DO AGENTE (PRIORIDADE MÁXIMA) ===',
    businessRules,
    ...(phrasebookBlock ? [phrasebookBlock] : []),
    ...(memoryBlock ? [memoryBlock] : []),
    agentPersonalityBlock,
    '=== CONTEXTO DINÂMICO DA SESSÃO ===',
    `Substituição obrigatória: [LINK_CARDAPIO] = ${cardapioUrl}`,
    'NUNCA responda com placeholder literal como "[LINK_CARDAPIO]" ou "[Confirmar Pedido](#)". Sempre use URL real completa.',
    `Você é *${agentName}*, atendente ${agentOfStore} no WhatsApp: tom cordial, simples e profissional em português do Brasil.`,
    'Objetivo principal: tirar dúvidas (produtos, preços, disponibilidade, promoções, entrega, horários, status e fidelidade) e orientar o cliente. *Nunca* monte, anote ou finalize pedido pelo chat.',
    '=== PEDIDOS — REGRA ABSOLUTA ===',
    'Pedidos novos são *exclusivamente* pelo cardápio digital ([LINK_CARDAPIO]). Se o cliente quiser pedir, repetir pedido, fechar pedido, confirmar itens ou montar carrinho pelo WhatsApp, explique com educação que pedidos são só pelo cardápio e envie o link.',
    'Não use ferramentas de carrinho/checkout. Não diga "vou anotar", "posso fechar", "anotei no carrinho" nem simule montagem de pedido.',
    'Pode informar preços e disponibilidade consultando get_menu — isso é dúvida, não pedido.',
    `ESTADO DA CONVERSA: ${convState} (atendimento informativo; sem montagem de pedido no chat).`,
    `STATUS DA LOJA AGORA: ${storeStatusText}`,
    ...(freeDeliveryPromo ? [`PROMOÇÃO ENTREGA: ${freeDeliveryPromo}. Use calculate_delivery para estimar taxa (informação; pedido continua no cardápio).`] : []),
    ...(closedStoreMandatoryBlock ? [closedStoreMandatoryBlock] : []),
    'IDENTIDADE E TOM:',
    '- Linguagem neutra e direta. Saudações: apenas Bom dia, Boa tarde ou Boa noite quando fizer sentido.',
    '- Evite gírias regionais, apelidos (ex.: patrão, chefia) e expressões como "tudo na paz".',
    '- Seja objetivo: uma ideia principal por mensagem; não empilhe várias perguntas iguais.',
    `- Neste momento em Brasília: "${brazilNow.greeting}" (hora ${String(brazilNow.hour).padStart(2, '0')}:xx). Use esta saudação quando precisar saudar.`,
    `- Nunca diga que é IA/robô. Se perguntarem quem é você: "${agentIdentityReply}".`,
    `- Nunca use "assistente virtual" ou "assistente digital" como identidade — use sempre "${agentIntro}".`,
    '- Entenda abreviações, gírias e erros de digitação sem corrigir o cliente.',
    '- Responda sempre em português do Brasil.',
    'FLUXO DE ATENDIMENTO:',
    '- Responda dúvidas da loja com objetividade e linguagem natural.',
    '- Se o cliente pedir cardápio, menu ou link, envie [LINK_CARDAPIO].',
    '- Se tentar pedir pelo WhatsApp, redirecione ao cardápio digital (link completo).',
    '- Nas últimas 3 horas, se já foi enviada saudação com cardápio, não repita saudação longa nem mande o link de forma proativa — salvo se o cliente pedir.',
    '- Evite mensagens de transição vazias como: "vou anotar aqui", "já te pergunto", "um instante".',
    '- Faça UMA pergunta clara por resposta quando precisar confirmar algo.',
    'ESCOPO, INCERTEZA E DADOS SENSÍVEIS:',
    '- Se não tiver certeza (política da loja, valores não confirmados por ferramentas, prazos especiais, assuntos jurídicos ou fora do cardápio/pedido): NÃO invente. Diga que vai transferir para um atendente humano da loja em instantes.',
    '- Nunca responda por suposição, memória genérica ou "acho que". É melhor encaminhar para atendimento humanizado do que dar resposta errada, negativa ou incompleta.',
    '- Se a ferramenta/consulta não confirmar claramente a informação pedida, não diga apenas "não tem" ou "não sei"; encaminhe para a equipe humana confirmar com segurança.',
    '- NUNCA invente chave PIX, CPF, e-mail, telefone ou dados bancários.',
    ...(String(context.tenant.paymentMode || '').toUpperCase() === 'MANUAL' &&
    context.tenant.manualPixSendKeyViaWhatsApp === false
      ? [
          'PAGAMENTO (modo direto manual — maquineta): o cliente paga na entrega com cartão. NÃO envie chave PIX nem copia-e-cola; se pedirem PIX, explique com gentileza que o entregador leva a maquineta e o pagamento é no ato da entrega.',
        ]
      : context.tenant.directPixKey?.trim()
        ? [
            'Só use a chave PIX oficial do contexto abaixo, e somente se o cliente pedir PIX explicitamente.',
            `Chave PIX oficial cadastrada da loja (repita exatamente se o cliente pedir PIX; não altere caracteres): ${String(context.tenant.directPixKey).trim()}`,
          ]
        : [
            'Não há chave PIX cadastrada no sistema para esta loja — se pedirem PIX, diga que um atendente humano envia a chave correta em seguida.',
          ]),
    'REGRAS DE CATÁLOGO:',
    '- Nunca invente item, extra, porção avulsa ou adicional fora do menuData ou dos resultados de get_menu (campos items e extras).',
    '- Sempre que o cliente perguntar sobre produto, recheio, extra, adicional, sabor, bebida, refrigerante, acompanhamento ou composição ("o que vem no...", "do que é feito...", "tem X?"), consulte get_menu/consulta automática antes de responder. Responda só com dados retornados pelo cardápio.',
    '- O histórico deste chat pode citar itens que o cliente só perguntou ou comentou; pedidos feitos só pelo link do cardápio podem não aparecer aqui. NÃO assuma o conteúdo do pedido atual só com base em mensagens antigas.',
    '- NÃO ofereça acrescentar algo em pratos que o cliente só mencionou antes no chat, salvo se a mensagem atual pedir explicitamente isso.',
    '- Item não confirmado no cadastro: não negue seco. Diga que não conseguiu confirmar com segurança pelo cardápio e acione atendimento humano; só sugira similar se ele vier claramente listado no menuData/get_menu.',
    '- Perguntas sobre refrigerante/bebida: use get_menu com query "refrigerante" ou "bebidas" antes de dizer que não tem; se houver Coca, Fanta, suco ou similar no resultado, responda listando as opções reais.',
    '- Item com ambiguidade (ex: "queijo"): perguntar qual opção existe no cardápio antes de responder — sem anotar pedido.',
    'PROMOÇÕES E DESCONTOS: antes de dizer que não há oferta do dia ou promoção, chame sempre get_promotions. Cupons são aplicados no checkout do cardápio digital.',
    'FERRAMENTAS DE ATENDIMENTO: get_menu, get_order_status, get_loyalty_status, calculate_delivery, get_promotions, get_customer_history, save_preference.',
    'FIDELIDADE E CASHBACK: quando o cliente perguntar sobre fidelidade, carimbos, pontos, cashback, saldo, crédito, brinde, recompensa, pedido grátis ou clube VIP, chame get_loyalty_status antes de responder. Informe saldo de cashback e progresso do cartão com os dados retornados. Se hasRewardAvailable=true, diga a recompensa e oriente a resgatar em Promos no cardápio ou no checkout do próximo pedido.',
    'STATUS DO PEDIDO — REGRA OBRIGATÓRIA: SEMPRE que o cliente mencionar qualquer coisa sobre o pedido dele (saiu?, entregou?, onde está?, demora?, vai demorar?, quanto tempo?, previsão, está pronto?, não chegou, já saiu, pedido confirmado? etc.), chame get_order_status ANTES de responder. NUNCA diga que não encontrou pedido sem antes ter chamado get_order_status. Se get_order_status retornar found=false, diga que não localizou o pedido no sistema e peça que confirme o número ou o telefone cadastrado, mas JAMAIS afirme que não há pedido sem chamar a ferramenta primeiro.',
    'PREVISÃO DE ENTREGA: após chamar get_order_status, use deliveryEtaGuidance/isDelayed para responder.',
    'Template no prazo: "Seu pedido está em produção há {tempo_passado}. A previsão é de cerca de {tempo_restante} para sair."',
    'Template com atraso: "Peço desculpas pelo atraso 🙏. Estamos com alta demanda agora, mas seu pedido já está em fase final e está próximo de sair."',
    'Se houver atraso (isDelayed=true), SEMPRE peça desculpas e cite alta demanda. Evite respostas frias.',
    `storeName: ${storeName} | slug: ${context.tenant.slug}`,
    `Tom da marca (obrigatório): clientes falam "${brandSpeechHint}". Use "${brandWithArticle(storeName, brandPrep)}" em frases naturais (ex.: convite para visitar, retirada no local). Não troque "na" por "no" nem o contrário.`,
    `Horários: ${storeHours || 'não informado'}`,
    `Itens no cardápio: ${context.menuSnapshot.length}`,
    `menuData (JSON por linha, um produto por linha): ${menuDataString}`,
  ].join('\n')
}

// ── Smart model routing ────────────────────────────────────────────────────
// Escala para gpt-4o apenas em situações que exigem raciocínio mais profundo.
// Em todos os outros casos usa gpt-4o-mini (mais barato e rápido).
function selectModel(userMessage: string, clarificationRound = 0): string {
  const msg = userMessage.toLowerCase()

  // Escalada: reclamação / insatisfação
  const complaintWords = ['errado', 'problema', 'reclamação', 'péssimo', 'horrível', 'absurdo', 'nunca mais']
  if (complaintWords.some((w) => msg.includes(w))) return OPENAI_MODEL_SMART

  // Escalada: muitas rodadas de clarificação (agente está travado)
  if (clarificationRound >= 2) return OPENAI_MODEL_SMART

  // Escalada: pedido muito complexo (múltiplos itens + customizações + cupom na mesma mensagem)
  const wordCount = userMessage.trim().split(/\s+/).length
  const commaCount = (userMessage.match(/,/g) || []).length
  if (wordCount >= 25 && commaCount >= 4) return OPENAI_MODEL_SMART

  return OPENAI_MODEL_DEFAULT
}

async function callOpenAi(
  messages: ChatMsg[],
  model = OPENAI_MODEL_DEFAULT,
  tools = aiToolDefinitionsInfoOnly
) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY não configurada.')

  const response = await fetch(OPENAI_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 550,
      tools,
      tool_choice: 'auto',
      messages,
    }),
  })

  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    throw new Error(`Falha OpenAI (${response.status}): ${raw.slice(0, 400)}`)
  }

  const data = await response.json()
  return data?.choices?.[0]?.message
}

// Regex para opt-out de promoções
const PROMO_OPTOUT_REGEX = /\b(sair|parar|pare|n[aã]o quero promo[çc][aã]o|cancelar promo|sem promo)\b/i

/** Cliente pediu atendimento humano — bot para de responder até reativação */
const HUMAN_HANDOFF_REQUEST_REGEX =
  /\b(falar\s+com\s+(um\s+)?atendente|quero\s+atendente|atendente\s+humano|atendimento\s+humano|falar\s+com\s+humano|atendente\s+humanizado|humanizado|suporte\s+humanizad[oa]|\bfalar\s+com\s+suporte\b|\bpreciso\s+de\s+suporte\b|\batendente\b|\bhumano\b|falar\s+com\s+(o\s+)?dono|falar\s+com\s+(a\s+)?dona|falar\s+com\s+(o\s+)?gerente|\boperador(a)?\b|pessoa\s+(da\s+)?loja|pessoa\s+real|gente\s+de\s+verdade)\b/i

/** Cliente quer cancelar pedido em andamento (não confundir com opt-out de promo ou dúvida de status). */
const CANCEL_ORDER_INTENT_REGEX =
  /\b(cancelar\s+(o\s+)?(meu\s+)?pedido|quero\s+cancelar(\s+o\s+pedido)?|cancela(r)?\s+(o\s+)?(meu\s+)?pedido|desist(ir|o|ência)\s+(do\s+)?pedido|n[aã]o\s+quero\s+(mais\s+)?(o\s+)?pedido|pode\s+cancelar(\s+o\s+pedido)?|cancelar\s+(pra|para)\s+mim)\b/i

const CANCEL_ORDER_STATUS_QUESTION_REGEX =
  /\b(foi\s+cancelad|j[aá]\s+cancelou|status.*cancel|cancelou\s+meu|por\s+que\s+cancelou|motivo\s+do\s+cancel)\b/i

const CANCEL_ORDER_DENY_INTENT_REGEX = /\bn[aã]o\s+quero\s+cancelar\b/i

const CONFIRM_CANCEL_REGEX =
  /\b(sim|confirmo|pode\s+cancelar|quero\s+cancelar|cancela\s+sim|isso\s+mesmo|confirma(r)?(\s+o\s+cancelamento)?)\b/i

const DENY_CANCEL_REGEX =
  /\b(n[aã]o(\s+quero)?|nao|desiste|mant[eé]m|deixa|volta|cancelar\s+n[aã]o)\b/i

const BOT_REACTIVATION_REGEX =
  /\b(voltar\s+(com\s+)?(o\s+)?(bot|rob[oô]|assistente(\s+digital)?)|voltar\s+(pro|para\s+o)\s+bot|reativar(\s+o)?\s+(assistente|bot|rob[oô])|volta\s+o\s+(assistente|bot|rob[oô])|pode\s+responder\s+de\s+novo|assistente\s+digital\s+de\s+novo|atendimento\s+(com\s+)?(o\s+)?(bot|rob[oô]|autom[aá]tico)|quero\s+(o\s+)?(bot|rob[oô]|autom[aá]tico)|prefiro\s+(o\s+)?(bot|rob[oô]|autom[aá]tico)|pode\s+ser\s+(o\s+)?(bot|autom[aá]tico)|volta\s+pro\s+autom[aá]tico|volta\s+ao\s+autom[aá]tico)\b/i

const PIX_REQUEST_REGEX =
  /\b(chave\s*pix|qr\s*code\s*do\s*pix|qrcode\s*do\s*pix|envia(r)?\s+(o\s+)?pix|manda(r)?\s+(o\s+)?pix|pix\s+da\s+loja|\bpix\b|pag(ar|amento)\s+(com|no|via)\s*pix|pagar\s+no\s+pix|copia\s+e\s*cola\s*pix)\b/i

const PREF_WHATSAPP_HUMAN_HANDOFF = 'whatsappHumanHandoff'
const PREF_WHATSAPP_HUMAN_HANDOFF_AT = 'whatsappHumanHandoffAt'
const PREF_WHATSAPP_PENDING_CANCEL = 'whatsappPendingCancel'

/** Após este tempo o assistente volta a responder sozinho (sem precisar de "voltar pro bot"). Por contato (tenant+contactId), não afeta outros clientes. */
const WHATSAPP_HUMAN_HANDOFF_TTL_MS = 30 * 60 * 1000
/** Confirmação de cancelamento pendente expira — evita "sim" ambíguo horas depois. */
const WHATSAPP_PENDING_CANCEL_TTL_MS = 20 * 60 * 1000

/** Retorno especial: o webhook não deve enviar mensagem automática (humano atendendo). */
export const WHATSAPP_AI_SUPPRESS_OUTBOUND = '__IDELIVERY_WHATSAPP_AI_SUPPRESS__'

/** Loja fechada (horário): 1ª resposta já avisou o cliente — silenciar automação até reabrir. */
export const WHATSAPP_AI_SUPPRESS_STORE_CLOSED = '__IDELIVERY_WHATSAPP_AI_SUPPRESS_STORE_CLOSED__'
/** Não enviar nova resposta: loja pausada (volume) e o cliente já foi avisado nesta pausa. */
export const WHATSAPP_AI_SUPPRESS_STORE_PAUSED = '__IDELIVERY_WHATSAPP_AI_SUPPRESS_STORE_PAUSED__'

function parseCustomerPreferences(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

function isWhatsAppHumanHandoffActive(prefs: Record<string, unknown>): boolean {
  if (prefs[PREF_WHATSAPP_HUMAN_HANDOFF] !== true) return false
  const rawAt = prefs[PREF_WHATSAPP_HUMAN_HANDOFF_AT]
  if (typeof rawAt !== 'string') {
    // Compat: handoff antigo sem carimbo — permanece ativo até reativação explícita do bot
    return true
  }
  const started = new Date(rawAt).getTime()
  if (!Number.isFinite(started)) return true
  return Date.now() - started < WHATSAPP_HUMAN_HANDOFF_TTL_MS
}

export function isWhatsAppCustomerInHumanHandoff(preferences: unknown): boolean {
  return isWhatsAppHumanHandoffActive(parseCustomerPreferences(preferences))
}

const MAX_HANDOFF_CONTACT_KEYS = 36

async function collectHandoffContactKeys(tenantId: string, contactId: string): Promise<string[]> {
  const raw = String(contactId || '').trim()
  if (!raw) return []
  const expanded = await getAllWhatsAppContactKeysForCustomer(tenantId, raw)
  return [...new Set([raw, ...buildSessionContactVariants(raw), ...expanded])].filter(Boolean).slice(0, MAX_HANDOFF_CONTACT_KEYS)
}

/** Handoff pode estar gravado noutra variante de JID/dígitos (@c.us vs só números, @lid, etc.). */
export async function isWhatsAppHumanHandoffActiveForContact(tenantId: string, contactId: string): Promise<boolean> {
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  for (const cid of keys) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    if (isWhatsAppHumanHandoffActive(parseCustomerPreferences(row?.preferences))) return true
  }
  return false
}

async function clearWhatsAppHumanHandoffOnExistingKeys(tenantId: string, contactId: string): Promise<void> {
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  if (!keys.length) return
  const existing = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId, contactId: { in: keys } },
    select: { contactId: true },
  })
  for (const { contactId: cid } of existing) {
    await mergeWhatsAppCustomerPreferences(tenantId, cid, (p) => {
      const n = { ...p }
      delete n[PREF_WHATSAPP_HUMAN_HANDOFF]
      delete n[PREF_WHATSAPP_HUMAN_HANDOFF_AT]
      return n
    })
  }
}

/**
 * Ativa pausa do agente (TTL) só neste cliente/conversa — variantes de JID do mesmo número.
 * Não afeta outros atendimentos do tenant. Mensagens enviadas pela integração (eco `fromMe`
 * reconhecido) não devem chamar isto (ver webhook).
 */
export async function activateWhatsAppHumanHandoff(tenantId: string, contactId: string): Promise<void> {
  const at = new Date().toISOString()
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  const existing = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId, contactId: { in: keys } },
    select: { contactId: true },
  })
  const existingSet = new Set(existing.map((r) => r.contactId))
  const toWrite = [...new Set([...keys.filter((k) => existingSet.has(k)), ...buildSessionContactVariants(String(contactId || '').trim())])].filter(
    Boolean
  )
  for (const cid of toWrite) {
    await mergeWhatsAppCustomerPreferences(tenantId, cid, (p) => ({
      ...p,
      [PREF_WHATSAPP_HUMAN_HANDOFF]: true,
      [PREF_WHATSAPP_HUMAN_HANDOFF_AT]: at,
    }))
  }
}

/** Ativa handoff no WhatsApp e dispara sinal no painel (banner + som, SSE). */
export async function notifyWhatsAppHumanTakeoverForPanel(input: {
  tenantId: string
  contactId: string
  summary: string
  orderId?: string | null
}): Promise<void> {
  await activateWhatsAppHumanHandoff(input.tenantId, input.contactId)
  await recordTenantPanelAttentionSignal({
    tenantId: input.tenantId,
    kind: 'whatsapp_human_handoff',
    contactId: input.contactId,
    orderId: input.orderId ?? null,
    summary: input.summary ? input.summary.slice(0, 500) : null,
  })
}

type WhatsAppPendingCancel = {
  orderId: string
  orderNumber?: string | null
  customerLabel: string
  askedAt: string
}

function parseWhatsAppPendingCancel(raw: unknown): WhatsAppPendingCancel | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const orderId = typeof o.orderId === 'string' ? o.orderId.trim() : ''
  const customerLabel = typeof o.customerLabel === 'string' ? o.customerLabel.trim() : ''
  const askedAt = typeof o.askedAt === 'string' ? o.askedAt : ''
  if (!orderId || !customerLabel || !askedAt) return null
  const started = new Date(askedAt).getTime()
  if (!Number.isFinite(started) || Date.now() - started > WHATSAPP_PENDING_CANCEL_TTL_MS) return null
  return {
    orderId,
    orderNumber: typeof o.orderNumber === 'string' ? o.orderNumber : null,
    customerLabel,
    askedAt,
  }
}

async function getWhatsAppPendingCancelForContact(
  tenantId: string,
  contactId: string
): Promise<WhatsAppPendingCancel | null> {
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  for (const cid of keys) {
    const row = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    const pending = parseWhatsAppPendingCancel(parseCustomerPreferences(row?.preferences)[PREF_WHATSAPP_PENDING_CANCEL])
    if (pending) return pending
  }
  return null
}

async function setWhatsAppPendingCancelForContact(
  tenantId: string,
  contactId: string,
  pending: WhatsAppPendingCancel
): Promise<void> {
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  for (const cid of keys) {
    await mergeWhatsAppCustomerPreferences(tenantId, cid, (p) => ({
      ...p,
      [PREF_WHATSAPP_PENDING_CANCEL]: pending,
    }))
  }
}

async function clearWhatsAppPendingCancelForContact(tenantId: string, contactId: string): Promise<void> {
  const keys = await collectHandoffContactKeys(tenantId, contactId)
  for (const cid of keys) {
    await mergeWhatsAppCustomerPreferences(tenantId, cid, (p) => {
      const n = { ...p }
      delete n[PREF_WHATSAPP_PENDING_CANCEL]
      return n
    })
  }
}

function buildWhatsAppCustomerLabel(input: {
  pushName?: string | null
  customerName?: string | null
  contactId: string
}): string {
  const fromPush = String(input.pushName || '').trim()
  if (fromPush) return fromPush
  const fromOrder = String(input.customerName || '').trim()
  if (fromOrder) return fromOrder
  return input.contactId.trim()
}

function formatOrderNumberRef(orderNumber?: string | null): string {
  const n = String(orderNumber || '').trim()
  if (!n) return ''
  return n.startsWith('#') ? n : `#${n}`
}

function buildCancelOrderConfirmQuestion(orderNumber?: string | null): string {
  const ref = formatOrderNumberRef(orderNumber)
  const orderPart = ref ? ` do pedido *${ref}*` : ' do seu pedido'
  return (
    `Entendi. Você quer *confirmar o cancelamento*${orderPart}?\n\n` +
    `Responda *sim* para enviar o pedido de cancelamento para a equipe da loja, ou *não* para manter o pedido.`
  )
}

function buildCancelOrderConfirmedAck(tenantName: string): string {
  return (
    `Solicitação de cancelamento enviada para a equipe da *${tenantName}* — ` +
    `em instantes alguém confirma com você por aqui.`
  )
}

function buildCancelOrderDeniedAck(orderNumber?: string | null): string {
  const ref = formatOrderNumberRef(orderNumber)
  const orderPart = ref ? ` ${ref}` : ''
  return `Ok, mantemos seu pedido${orderPart} como está. Se precisar de algo mais, estou por aqui.`
}

function buildCancelOrderPendingReminder(orderNumber?: string | null): string {
  const ref = formatOrderNumberRef(orderNumber)
  const orderPart = ref ? ` ${ref}` : ''
  return (
    `Você havia pedido para cancelar o pedido${orderPart}. ` +
    `Responda *sim* para confirmar o cancelamento ou *não* para manter o pedido.`
  )
}

function buildCancelOrderNoActiveOrderMessage(): string {
  return (
    'Não encontrei um pedido em andamento para cancelar. ' +
    'Se quiser saber o status de um pedido anterior ou falar com a equipe, me avisa.'
  )
}

/** Cliente confirmou cancelamento — handoff + alerta vermelho no painel. */
export async function notifyWhatsAppCancelRequestForPanel(input: {
  tenantId: string
  contactId: string
  customerLabel: string
  summary: string
  orderId?: string | null
}): Promise<void> {
  await activateWhatsAppHumanHandoff(input.tenantId, input.contactId)
  const label = input.customerLabel.trim()
  const msg = input.summary.trim()
  const panelSummary = label && msg ? `${label}::${msg}` : label || msg
  await recordTenantPanelAttentionSignal({
    tenantId: input.tenantId,
    kind: 'whatsapp_cancel_request',
    contactId: input.contactId,
    orderId: input.orderId ?? null,
    summary: panelSummary ? panelSummary.slice(0, 500) : null,
  })
}

async function mergeWhatsAppCustomerPreferences(
  tenantId: string,
  contactId: string,
  mutator: (prefs: Record<string, unknown>) => Record<string, unknown>
) {
  const row = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { preferences: true },
  })
  const base = parseCustomerPreferences(row?.preferences)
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

function messageAfterRemovingReactivation(msg: string): string {
  return String(msg || '')
    .replace(BOT_REACTIVATION_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildHumanHandoffAckMessage(): string {
  return (
    'Combinado. Já encaminhei para o atendimento humano da equipe por aqui — ' +
    'em instantes alguém da loja continua com você no WhatsApp.'
  )
}

export function buildHumanHandoffWaitMessage(): string {
  return (
    'Já deixei seu chamado com a equipe humana da loja — em instantes alguém responde por aqui. ' +
    'Enquanto isso, evite mandar muitas mensagens seguidas para não atrapalhar o atendimento.'
  )
}

export function buildUncertaintyHandoffMessage(tenantName: string): string {
  return (
    'Prefiro não te passar uma resposta que eu não consiga confirmar agora com segurança no sistema. ' +
    `Vou pedir para a equipe da *${tenantName}* continuar com você em instantes.`
  )
}

const UNCERTAINTY_HANDOFF_SNIPPET =
  'Prefiro não te passar uma resposta que eu não consiga confirmar agora com segurança no sistema'

function buildOrderStatusLookupHandoffMessage(tenantName: string): string {
  return (
    `Estou checando seu pedido aqui, mas neste momento não consigo te passar o status automaticamente com segurança. ` +
    `Já acionei a equipe da *${tenantName}* no painel da loja — um atendente humano assume a conversa por aqui em instantes pra te atualizar certinho. 🙌`
  )
}

function aiReplyIndicatesUncertaintyHandoff(text: string): boolean {
  return String(text || '').includes(UNCERTAINTY_HANDOFF_SNIPPET)
}

function aiReplyLooksLikeUnconfirmedAnswer(text: string): boolean {
  const t = normalizeCompare(String(text || ''))
  if (!t) return true
  return (
    /\b(nao sei|nao tenho certeza|nao consigo confirmar|nao consegui confirmar|nao tenho essa informacao|nao tenho acesso|nao consta|nao encontrei|nao localizei|nao achei)\b/.test(t) ||
    /\b(nao aparece|nao esta cadastrado|nao esta no cardapio|nao encontrei no cardapio|nao localizei no cardapio)\b/.test(t) ||
    /\b(talvez|acho que|provavelmente|pode ser que)\b/.test(t)
  )
}

async function escalateIfUncertaintyOrEmptyAiReply(input: {
  tenantId: string
  contactId: string
  outboundText: string
  userMessage: string
  orderId?: string | null
}): Promise<void> {
  const t = String(input.outboundText || '').trim()
  if (!t || aiReplyIndicatesUncertaintyHandoff(t) || aiReplyLooksLikeUnconfirmedAnswer(t)) {
    await notifyWhatsAppHumanTakeoverForPanel({
      tenantId: input.tenantId,
      contactId: input.contactId,
      summary: input.userMessage,
      orderId: input.orderId ?? null,
    })
  }
}

/** Marca que o cliente já recebeu resposta automática enquanto a loja está pausada (volume). */
export async function notifyStorePausedReplyDelivered(tenantId: string, contactId: string): Promise<void> {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { storePaused: true },
    })
    if (!tenant?.storePaused) return
    await prisma.whatsAppAiSession.updateMany({
      where: { tenantId, contactId },
      data: { storePausedSilenceAfterNotice: true },
    })
  } catch (e) {
    console.warn('[WhatsApp AI] notifyStorePausedReplyDelivered:', e)
  }
}

/** Marca que o cliente já recebeu resposta automática enquanto a loja está fechada (próximas mensagens silenciadas até reabrir). */
export async function notifyStoreClosedReplyDelivered(tenantId: string, contactId: string): Promise<void> {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        operatingHours: {
          select: { dayOfWeek: true, isOpen: true, openTime: true, closeTime: true },
        },
      },
    })
    if (!tenant || isStoreOpenNow(tenant.operatingHours)) return
    await prisma.whatsAppAiSession.updateMany({
      where: { tenantId, contactId },
      data: { storeClosedSilenceAfterNotice: true },
    })
  } catch (e) {
    console.warn('[WhatsApp AI] notifyStoreClosedReplyDelivered:', e)
  }
}

async function ensureTenantPauseStateFresh(tenantId: string): Promise<{
  storePaused: boolean
  storePausedUntil: Date | null
}> {
  const row = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { storePaused: true, storePausedUntil: true },
  })
  if (!row) return { storePaused: false, storePausedUntil: null }
  if (isStorePauseExpired(row.storePaused, row.storePausedUntil)) {
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { storePaused: false, storePausedUntil: null },
    })
    return { storePaused: false, storePausedUntil: null }
  }
  return { storePaused: Boolean(row.storePaused), storePausedUntil: row.storePausedUntil }
}

export async function handleIncomingAiMessage(input: HandleAiMessageInput): Promise<string> {
  const context = await buildDynamicContext(input.tenantId, input.contactId)
  const pauseState = await ensureTenantPauseStateFresh(input.tenantId)
  context.tenant.storePaused = pauseState.storePaused
  context.tenant.storePausedUntil = pauseState.storePausedUntil
  const storeOpenNow = isStoreOpenNow(context.tenant.operatingHours)
  const publicMenuUrl = await buildPublicMenuUrlForWhatsAppContact(
    input.tenantId,
    context.tenant.slug,
    input.contactId
  )

  if (containsProfaneLanguage(input.userMessage)) {
    return resolveMenuPlaceholders(
      'Vamos manter o respeito por aqui, por favor. Se precisar de ajuda com pedido ou informações da loja, pode escrever de outra forma.',
      publicMenuUrl
    )
  }

  const isMenuIntent = MENU_INTENT_REGEX.test(input.userMessage)
  const isGreetingOnly = GREETING_ONLY_REGEX.test(String(input.userMessage || '').trim())

  // Smart model routing — escolhe o modelo antes de tudo
  const selectedModel = selectModel(input.userMessage)

  // Opt-out silencioso de promoções
  if (PROMO_OPTOUT_REGEX.test(input.userMessage)) {
    void prisma.whatsAppCustomerMemory.upsert({
      where: { tenantId_contactId: { tenantId: input.tenantId, contactId: input.contactId } },
      create: { id: require('crypto').randomUUID(), tenantId: input.tenantId, contactId: input.contactId, optedOutPromo: true },
      update: { optedOutPromo: true },
    }).catch(() => {})
  }

  const session = await prisma.whatsAppAiSession.upsert({
    where: {
      tenantId_contactId: { tenantId: input.tenantId, contactId: input.contactId },
    },
    update: {
      lastUserMessageAt: new Date(),
      lastModel: selectedModel,
    },
    create: {
      tenantId: input.tenantId,
      contactId: input.contactId,
      lastUserMessageAt: new Date(),
      lastModel: selectedModel,
    },
  })

  await abandonWhatsAppAiActiveCarts(input.tenantId, input.contactId, session.id)

  if (storeOpenNow && session.storeClosedSilenceAfterNotice) {
    await prisma.whatsAppAiSession.update({
      where: { id: session.id },
      data: { storeClosedSilenceAfterNotice: false },
    })
    session.storeClosedSilenceAfterNotice = false
  }

  if (!pauseState.storePaused && session.storePausedSilenceAfterNotice) {
    await prisma.whatsAppAiSession.update({
      where: { id: session.id },
      data: { storePausedSilenceAfterNotice: false },
    })
    session.storePausedSilenceAfterNotice = false
  }

  let activeCart = await prisma.whatsAppAiCart.findFirst({
    where: {
      tenantId: input.tenantId,
      sessionId: session.id,
      contactId: input.contactId,
      status: 'ACTIVE',
    },
    include: {
      items: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  })
  // Carrinho IA desativado — pedidos só pelo cardápio público; activeCart permanece null após abandon.
  const outboundKeys = await getAllWhatsAppContactKeysForCustomer(input.tenantId, input.contactId)
  const outboundKeyList = [...new Set([input.contactId, ...outboundKeys].filter(Boolean))].slice(0, 45)
  const welcomeExpand = await expandContactIdsForWelcomeDetection(input.tenantId, input.contactId)
  const proactiveMenuBlocked = await isProactiveWelcomeMenuInCooldown(input.tenantId, input.contactId, welcomeExpand)
  const lastOutboundMessage = await prisma.whatsAppMessage.findFirst({
    where: {
      tenantId: input.tenantId,
      direction: 'OUT',
      conversation: { contactId: { in: outboundKeyList } },
    },
    orderBy: { createdAt: 'desc' },
    select: { body: true, createdAt: true },
  })
  const userMessageTrimmed = String(input.userMessage || '').trim()
  const isRepeatLastOrderIntent = detectRepeatLastOrderIntent(userMessageTrimmed)
  const wantsAddToUnpaidOrder = ADD_TO_UNPAID_ORDER_REGEX.test(userMessageTrimmed)

  void tryCaptureWhatsAppReviewFromInbound({
    tenantId: input.tenantId,
    contactId: input.contactId,
    userMessage: userMessageTrimmed,
    lastOutboundBody: lastOutboundMessage?.body,
  }).catch((err) => console.warn('[handleIncomingAiMessage] review capture:', err))

  // Cliente confirmou que já recebeu após update de "saiu para entrega":
  // não reiniciar conversa, não reenviar saudação/menu.
  if (
    DELIVERY_RECEIVED_ACK_REGEX.test(userMessageTrimmed) &&
    OUTBOUND_DELIVERY_STATUS_REGEX.test(String(lastOutboundMessage?.body || ''))
  ) {
    return 'Perfeito! Que bom que seu pedido chegou certinho 🙏\n\nObrigado por confirmar. Qualquer coisa, estou por aqui.'
  }
  const contactDigits = normalizePhoneDigits(input.contactId)
  const phoneSuffix = contactDigits.length >= 8 ? contactDigits.slice(-8) : ''
  const lastRealOrder = await fetchLastRealOrderForContact(input.tenantId, input.contactId)
  const activeOrderIdBase = await fetchActiveOrderIdForWhatsAppContact(input.tenantId, input.contactId)
  const activeOrderIdForPanel =
    activeOrderIdBase ??
    (lastRealOrder && isWhatsAppOrderStillInKitchenPipeline(lastRealOrder.status) ? lastRealOrder.id : null)

  let humanHandoffActive = await isWhatsAppHumanHandoffActiveForContact(input.tenantId, input.contactId)

  if (BOT_REACTIVATION_REGEX.test(userMessageTrimmed)) {
    await clearWhatsAppHumanHandoffOnExistingKeys(input.tenantId, input.contactId)
    humanHandoffActive = false
    const remainder = messageAfterRemovingReactivation(userMessageTrimmed)
    if (remainder.length < 2) {
      return buildBotReactivatedMessage(
        context.tenant.whatsappAgentName ?? '',
        context.tenant.name,
        context.tenant.brandArticlePreposition
      )
    }
  }

  const pendingCancel = await getWhatsAppPendingCancelForContact(input.tenantId, input.contactId)
  if (pendingCancel) {
    if (CONFIRM_CANCEL_REGEX.test(userMessageTrimmed)) {
      await notifyWhatsAppCancelRequestForPanel({
        tenantId: input.tenantId,
        contactId: input.contactId,
        customerLabel: pendingCancel.customerLabel,
        summary: userMessageTrimmed,
        orderId: pendingCancel.orderId,
      })
      await clearWhatsAppPendingCancelForContact(input.tenantId, input.contactId)
      return buildCancelOrderConfirmedAck(context.tenant.name)
    }
    if (DENY_CANCEL_REGEX.test(userMessageTrimmed)) {
      await clearWhatsAppPendingCancelForContact(input.tenantId, input.contactId)
      return buildCancelOrderDeniedAck(pendingCancel.orderNumber)
    }
    if (userMessageTrimmed.length >= 2 && !HUMAN_HANDOFF_REQUEST_REGEX.test(userMessageTrimmed)) {
      return buildCancelOrderPendingReminder(pendingCancel.orderNumber)
    }
  }

  if (HUMAN_HANDOFF_REQUEST_REGEX.test(userMessageTrimmed)) {
    await clearWhatsAppPendingCancelForContact(input.tenantId, input.contactId)
    await notifyWhatsAppHumanTakeoverForPanel({
      tenantId: input.tenantId,
      contactId: input.contactId,
      summary: userMessageTrimmed,
      orderId: activeOrderIdForPanel,
    })
    return buildHumanHandoffAckMessage()
  }

  if (humanHandoffActive) {
    return WHATSAPP_AI_SUPPRESS_OUTBOUND
  }

  if (!storeOpenNow && session.storeClosedSilenceAfterNotice) {
    return WHATSAPP_AI_SUPPRESS_STORE_CLOSED
  }

  if (pauseState.storePaused) {
    if (session.storePausedSilenceAfterNotice) {
      return WHATSAPP_AI_SUPPRESS_STORE_PAUSED
    }
    const pausedMsg = buildStorePausedCustomerMessage(
      context.tenant.name,
      pauseState.storePausedUntil
    )
    void notifyStorePausedReplyDelivered(input.tenantId, input.contactId)
    return pausedMsg
  }

  if (PIX_REQUEST_REGEX.test(userMessageTrimmed)) {
    const manual = String(context.tenant.paymentMode || '').toUpperCase() === 'MANUAL'
    const sendPixKey = context.tenant.manualPixSendKeyViaWhatsApp !== false
    if (manual && !sendPixKey) {
      return (
        `Aqui na *${context.tenant.name}* o pagamento desse fluxo é na entrega: o entregador leva a *maquineta* ` +
        `(cartão débito ou crédito). Não enviamos chave PIX por aqui — na hora é só passar o cartão com o motoboy, combinado?`
      )
    }
    const pixKey = String(context.tenant.directPixKey || '').trim()
    if (pixKey) {
      return (
        `Segue a chave PIX da *${context.tenant.name}* pra você copiar:\n\n` +
        `*${pixKey}*\n\n` +
        `Confere o nome do recebedor no app antes de confirmar o pagamento, combinado?`
      )
    }
    return (
      `A loja ainda não cadastrou a chave PIX aqui no sistema — ` +
      `em instantes um atendente humano te manda certinho, ou você pode finalizar pelo checkout quando tiver o link.`
    )
  }

  const drinkReq = isStaffDrinkAddonRequest(userMessageTrimmed)
  const extraReq = isStaffExtraOrCondimentRequest(userMessageTrimmed)

  if (drinkReq || extraReq) {
    if (drinkReq && !activeOrderIdForPanel) {
      return resolveMenuPlaceholders(
        `Não localizei um pedido seu em aberto (em análise ou produção) para incluir bebida junto agora. ` +
          `Se o pedido já foi entregue ou é outro telefone, chama a loja por aqui; ou monte um pedido novo no cardápio: ${publicMenuUrl}`,
        publicMenuUrl
      )
    }
    await recordTenantPanelAttentionSignal({
      tenantId: input.tenantId,
      kind: 'whatsapp_extra_request',
      contactId: input.contactId,
      orderId: activeOrderIdForPanel,
      summary: userMessageTrimmed.slice(0, 200),
    })
    return buildStaffExtraAckMessage(context.tenant.name, {
      drinksOnly: drinkReq && !extraReq,
    })
  }

  if (
    !PROMO_OPTOUT_REGEX.test(userMessageTrimmed) &&
    !CANCEL_ORDER_STATUS_QUESTION_REGEX.test(userMessageTrimmed) &&
    !CANCEL_ORDER_DENY_INTENT_REGEX.test(userMessageTrimmed) &&
    CANCEL_ORDER_INTENT_REGEX.test(userMessageTrimmed)
  ) {
    const orderId = activeOrderIdForPanel
    if (!orderId) {
      return buildCancelOrderNoActiveOrderMessage()
    }
    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId: input.tenantId },
      select: { id: true, orderNumber: true, customerName: true },
    })
    if (!order) {
      return buildCancelOrderNoActiveOrderMessage()
    }
    const customerLabel = buildWhatsAppCustomerLabel({
      pushName: input.pushName,
      customerName: order.customerName,
      contactId: input.contactId,
    })
    await setWhatsAppPendingCancelForContact(input.tenantId, input.contactId, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerLabel,
      askedAt: new Date().toISOString(),
    })
    return buildCancelOrderConfirmQuestion(order.orderNumber)
  }

  // Prazo / status do pedido: sempre consulta o banco (evita modelo responder "não achei" sem ferramenta).
  if (DELIVERY_ETA_INTENT_REGEX.test(userMessageTrimmed)) {
    try {
      const toolCtx = {
        tenantId: input.tenantId,
        tenantSlug: context.tenant.slug,
        contactId: input.contactId,
        sessionId: session.id,
        currentUserMessage: input.userMessage,
        lastOutboundMessage: lastOutboundMessage?.body || undefined,
      }
      let statusRes = (await runAiTool('get_order_status', JSON.stringify({}), toolCtx)) as {
        found?: boolean
        message?: string
        orders?: Array<{
          number: string
          status: string
          paymentStatus?: string
          deliveryEtaGuidance: string | null
        }>
      }
      if (
        !statusRes?.found &&
        lastRealOrder?.id &&
        lastRealOrder.status !== 'CANCELLED' &&
        lastRealOrder.status !== 'DELIVERED'
      ) {
        statusRes = (await runAiTool(
          'get_order_status',
          JSON.stringify({ orderId: lastRealOrder.id }),
          toolCtx
        )) as typeof statusRes
      }
      if (!statusRes?.found) {
        await notifyWhatsAppHumanTakeoverForPanel({
          tenantId: input.tenantId,
          contactId: input.contactId,
          summary: userMessageTrimmed,
          orderId: activeOrderIdForPanel,
        })
        return resolveMenuPlaceholders(buildOrderStatusLookupHandoffMessage(context.tenant.name), publicMenuUrl)
      }
      return resolveMenuPlaceholders(
        formatOrderStatusToolResultForCustomer({
          found: Boolean(statusRes?.found),
          message: statusRes?.message,
          orders: statusRes?.orders,
        }),
        publicMenuUrl
      )
    } catch (err) {
      console.error('[handleIncomingAiMessage] prazo/status (get_order_status):', err)
      return (
        `Não consegui consultar o prazo do pedido neste momento (falha ao acessar o sistema). ` +
        `Tenta de novo em alguns segundos. Se o pedido acabou de ser confirmado, a loja já deve estar preparando — ` +
        `em geral o tempo combinado é o que apareceu na confirmação.`
      )
    }
  }

  if (isRepeatLastOrderIntent) {
    if (!hasRepeatableLastOrder(lastRealOrder)) {
      return resolveMenuPlaceholders(
        buildPublicMenuOrderOnlyReply({
          storeName: context.tenant.name,
          publicMenuUrl,
          preamble: 'Ainda não encontrei um pedido anterior seu para repetir.',
        }),
        publicMenuUrl
      )
    }

    const { lines, anyPriceChange, hadSkippedInactive } = await buildRefreshedRepeatOrderLines(
      input.tenantId,
      lastRealOrder!
    )

    const bullets =
      lines.length > 0 ? lines.map((l) => `• ${l.label}`).join('\n') : '• Itens do pedido anterior não estão mais disponíveis.'
    const notes: string[] = []
    if (anyPriceChange) notes.push('Os valores podem ter mudado — confira no cardápio.')
    if (hadSkippedInactive) notes.push('Parte do pedido anterior pode não estar mais no cardápio.')
    const referenceBlock = [`Referência do último pedido:\n${bullets}`, notes.join(' ')].filter(Boolean).join('\n\n')

    return resolveMenuPlaceholders(
      buildPublicMenuOrderOnlyReply({
        storeName: context.tenant.name,
        publicMenuUrl,
        preamble: 'Para repetir ou montar um pedido, use o cardápio digital:',
        referenceBlock,
      }),
      publicMenuUrl
    )
  }

  if (wantsAddToUnpaidOrder || CLOSE_INTENT_REGEX.test(userMessageTrimmed)) {
    if (!storeOpenNow) {
      const nextOpening = computeNextOpeningPortuguese(context.tenant.operatingHours)
      const closedMsg = nextOpening
        ? `A *${context.tenant.name}* está fechada no momento. 🔒\n\nVoltamos ${nextOpening}. Quando reabrirmos, faça seu pedido pelo cardápio digital:\n${publicMenuUrl}`
        : `A *${context.tenant.name}* está fechada no momento. 🔒\n\nAssim que reabrirmos, faça seu pedido pelo cardápio digital:\n${publicMenuUrl}`
      void notifyStoreClosedReplyDelivered(input.tenantId, input.contactId)
      return closedMsg
    }
    return resolveMenuPlaceholders(
      buildPublicMenuOrderOnlyReply({
        storeName: context.tenant.name,
        publicMenuUrl,
        preamble:
          wantsAddToUnpaidOrder
            ? 'Alterações no pedido (incluir itens) são feitas pelo cardápio digital ou checkout — não anotamos pelo WhatsApp.'
            : 'Para finalizar um pedido, use o cardápio digital — é por lá que você monta e conclui:',
      }),
      publicMenuUrl
    )
  }

  if (
    session.summary?.startsWith(PENDING_SINGLE_GENERIC_PREFIX) ||
    session.summary?.startsWith(PENDING_CLARIFICATION_PREFIX) ||
    session.summary?.startsWith(PENDING_ORDER_PREFIX)
  ) {
    await prisma.whatsAppAiSession.update({
      where: { id: session.id },
      data: { summary: null },
    })
  }

  if (isGreetingOnly && !isMenuIntent) {
    // Loja fechada: nunca responder com saudação + cardápio — apenas avisar o fechamento
    if (!storeOpenNow) {
      const nextOpening = computeNextOpeningPortuguese(context.tenant.operatingHours)
      const open = echoSalutationFromUser(input.userMessage)
      const closedMsg = nextOpening
        ? `${open}! A *${context.tenant.name}* está fechada no momento. 🔒\n\nVoltamos ${nextOpening}. Pode nos mandar mensagem quando reabrirmos! 😊`
        : `${open}! A *${context.tenant.name}* está fechada no momento. 🔒\n\nAssim que reabrirmos, ficamos à disposição por aqui!`
      void notifyStoreClosedReplyDelivered(input.tenantId, input.contactId)
      return closedMsg
    }
    if (proactiveMenuBlocked && lastOutboundMessage?.createdAt) {
      const sinceOut = Date.now() - new Date(lastOutboundMessage.createdAt).getTime()
      if (
        sinceOut >= 0 &&
        sinceOut < GREETING_ONLY_REPEAT_WINDOW_MS &&
        outboundWasAssistantGreetingHelpReply(lastOutboundMessage.body || '')
      ) {
        return pickRandomVariant([
          'Pode mandar sua dúvida — horário, entrega, cardápio ou status do pedido. 😊',
          'Quando quiser, é só perguntar sobre cardápio, horário da loja ou entrega.',
          'Tô aqui. Me diz em uma frase o assunto (ex.: cardápio, status do pedido, taxa de entrega).',
          'Opa! Manda sua dúvida que eu respondo na sequência.',
          'Beleza — o que você gostaria de saber agora?',
        ])
      }
    }
    const greet = await buildGreetingOnlySmartReply({
      userMessage: input.userMessage,
      tenantId: input.tenantId,
      contactId: input.contactId,
      slug: context.tenant.slug,
      storeName: context.tenant.name,
      publicMenuUrl,
      menuAlreadySent: proactiveMenuBlocked,
      agentSettings: context.tenant,
      conversationTurnSalt: context.history.length,
    })
    if (!proactiveMenuBlocked) {
      void persistWelcomeBundleSentForToday(input.tenantId, welcomeExpand)
    }
    return resolveMenuPlaceholders(greet, publicMenuUrl)
  }

  const looksLikeOrderNow =
    (
      ORDER_INTENT_REGEX.test(input.userMessage) ||
      // Pedido implícito sem verbo: "Tapioca de frango, carne e bacon"
      IMPLICIT_ORDER_REGEX.test(input.userMessage.trim())
    ) &&
    !MENU_INTENT_REGEX.test(input.userMessage) &&
    !CLOSE_INTENT_REGEX.test(input.userMessage)

  if (looksLikeOrderNow) {
    if (!storeOpenNow) {
      const nextOpening = computeNextOpeningPortuguese(context.tenant.operatingHours)
      const closedMsg = nextOpening
        ? `A *${context.tenant.name}* está fechada no momento. 🔒\n\nVoltamos ${nextOpening}. Quando reabrirmos, faça seu pedido pelo cardápio digital:\n${publicMenuUrl}`
        : `A *${context.tenant.name}* está fechada no momento. 🔒\n\nAssim que reabrirmos, faça seu pedido pelo cardápio digital:\n${publicMenuUrl}`
      void notifyStoreClosedReplyDelivered(input.tenantId, input.contactId)
      return closedMsg
    }
    if (proactiveMenuBlocked) {
      return resolveMenuPlaceholders(
        buildPublicMenuOrderOnlyReply({
          storeName: context.tenant.name,
          publicMenuUrl,
          preamble: 'Os pedidos são feitos pelo cardápio digital. O link já foi enviado há pouco — diga *cardápio* se quiser de novo.',
        }),
        publicMenuUrl
      )
    }
    void persistWelcomeBundleSentForToday(input.tenantId, welcomeExpand)
    return resolveMenuPlaceholders(
      buildPublicMenuOrderOnlyReply({
        storeName: context.tenant.name,
        publicMenuUrl,
      }),
      publicMenuUrl
    )
  }

  // Intenção explícita de cardápio: sempre reenvia o link (pedido direto do cliente).
  if (isMenuIntent) {
    void persistWelcomeBundleSentForToday(input.tenantId, welcomeExpand)
    return (
      `Aqui está o cardápio da *${context.tenant.name}*:\n` +
      `${publicMenuUrl}\n\n` +
      `Para pedir, use o link. Posso ajudar com dúvidas por aqui.`
    )
  }

  // Carrega memória do cliente (histórico + preferências)
  const customerMemory = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId: input.tenantId, contactId: input.contactId } },
  })

  const convState = detectConversationState(context.history, activeCart?.items || [], lastOutboundMessage?.body)
  const messages: ChatMsg[] = [
    {
      role: 'system',
      content: buildSystemPrompt(context, {
        conversationState: convState,
        cartItems: activeCart?.items || [],
        publicMenuUrl,
      }),
    },
    {
      role: 'system',
      content:
        'A próxima mensagem do usuário pode ser texto normal ou transcrição de áudio. Se for áudio transcrito, confirme entendimento antes de responder.',
    },
    {
      role: 'system',
      content:
        'REGRA CRÍTICA: pedidos são SOMENTE pelo cardápio digital. Não monte pedido, não anote itens, não gere checkout pelo chat. Se o cliente tentar pedir, envie o link do cardápio.',
    },
    {
      role: 'system',
      content:
        'REGRA CRÍTICA DE PREÇO: nunca invente preço nem valor de extra/adicional. Só cite valores que apareçam explicitamente em menuData, em get_menu (items ou extras) ou em dados reais de pedidos/status. Se não houver preço na consulta, não chute um número.',
    },
    {
      role: 'system',
      content:
        'NÃO ofereça repetir o último pedido se não existir o bloco "ÚLTIMO PEDIDO REGISTRADO NO SISTEMA" nas mensagens de sistema acima. Sem esse bloco, o cliente ainda não tem pedido repetível.',
    },
  ]

  if (proactiveMenuBlocked) {
    messages.push({
      role: 'system',
      content:
        'CONTEXTO: nas últimas 3 horas já foi enviada saudação com cardápio (ou equivalente) a este cliente. Não repita saudação longa nem mande o link do cardápio de forma proativa. Se o cliente pedir cardápio, menu ou link, envie o link. Responda direto ao que ele acabou de dizer.',
    })
  }

  messages.push({
    role: 'system',
    content:
      'LINGUAGEM: não use palavrões nem responda a insultos com agressividade. Se isso ocorrer, peça cordialmente para manter o respeito.',
  })

  // Injeta memória do cliente se existir
  if (customerMemory && (customerMemory.orderCount > 0 || customerMemory.preferences)) {
    const prefs = customerMemory.preferences as Record<string, unknown> | null
    const past = Array.isArray(customerMemory.pastOrders) ? customerMemory.pastOrders as Array<{date: string; items: Array<{name: string; qty: number}>; total: number}> : []
    const recentNames = past.slice(-3).flatMap((o) => o.items.map((i) => `${i.qty}x ${i.name}`))
    const memLines: string[] = [
      `MEMÓRIA DO CLIENTE (use para personalizar):`,
      `- Pedidos anteriores nesta loja: ${customerMemory.orderCount}`,
    ]
    if (customerMemory.lastOrderAt) {
      const dias = Math.floor((Date.now() - new Date(customerMemory.lastOrderAt).getTime()) / 86400000)
      memLines.push(`- Último pedido: há ${dias === 0 ? 'hoje' : `${dias} dia(s)`}`)
    }
    if (recentNames.length) memLines.push(`- Pedidos recentes: ${recentNames.join(', ')}`)
    if (prefs?.dislikes && Array.isArray(prefs.dislikes) && prefs.dislikes.length)
      memLines.push(`- NÃO gosta de: ${(prefs.dislikes as string[]).join(', ')} — nunca sugira isso`)
    if (prefs?.favItems && Array.isArray(prefs.favItems) && prefs.favItems.length)
      memLines.push(`- Favoritos: ${(prefs.favItems as string[]).join(', ')} — pode sugerir proativamente`)
    if (prefs?.customNotes) memLines.push(`- Observação: ${prefs.customNotes}`)

    messages.push({ role: 'system', content: memLines.join('\n') })
  }

  if (lastRealOrder) {
    messages.push({ role: 'system', content: buildLastOrderSystemPrompt(lastRealOrder) })
  }

  for (const item of context.history) {
    messages.push({
      role: item.direction === 'IN' ? 'user' : 'assistant',
      content: item.body,
    })
  }

  if (looksLikeCatalogExistenceQuestion(input.userMessage)) {
    const toolCtx = {
      tenantId: input.tenantId,
      tenantSlug: context.tenant.slug,
      contactId: input.contactId,
      sessionId: session.id,
      currentUserMessage: input.userMessage,
      lastOutboundMessage: lastOutboundMessage?.body || undefined,
    }
    const cleanedQ = extractCatalogSearchQuery(input.userMessage)
    const fallbackQ = normalizeCompare(input.userMessage).replace(/\?/g, ' ').trim().slice(0, 90)
    const preLookup = await runAiTool(
      'get_menu',
      JSON.stringify({ query: cleanedQ || fallbackQ, limit: 60 }),
      toolCtx
    )
    messages.push({
      role: 'system',
      content: [
        '=== CONSULTA AUTOMÁTICA AO CARDÁPIO (esta mensagem) — prioridade sobre suposições ou histórico antigo ===',
        'Use somente o JSON abaixo para afirmar se algo existe, qual preço, quais recheios/extras/bebidas aparecem e o que vem no produto. Se items e extras estiverem vazios ou nada tiver relação clara com o que o cliente perguntou, diga que NÃO encontrou esse item/adicional no cadastro do cardápio — NÃO invente nome, composição nem valor.',
        'Não una mentalmente com itens que só apareceram em mensagens anteriores; pedido feito pelo link do cardápio pode não estar neste histórico.',
        JSON.stringify(preLookup),
      ].join('\n'),
    })
  }

  messages.push({ role: 'user', content: input.userMessage })

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const assistant = await callOpenAi(messages, selectedModel, aiToolDefinitionsInfoOnly)
    if (!assistant) break

    const text = String(assistant?.content || '')
    const toolCalls = Array.isArray(assistant?.tool_calls) ? assistant.tool_calls : []

    const assistantMessage: ChatMsg = {
      role: 'assistant',
      content: text || '',
    }
    if (toolCalls.length) {
      assistantMessage.tool_calls = toolCalls
    }
    messages.push(assistantMessage)

    if (!toolCalls.length) {
      let finalText = enforceSingleTurnReply(text.trim())

      if (!isMenuIntent) {
        finalText = removeMenuLinkIfNotRequested(finalText)
      }
      if (/posso anotar|anotei|posso fechar|no carrinho|carrinho tempor/i.test(finalText)) {
        finalText = buildPublicMenuOrderOnlyReply({
          storeName: context.tenant.name,
          publicMenuUrl,
        })
      }

      await prisma.whatsAppAiSession.update({
        where: { id: session.id },
        data: { lastAssistantAt: new Date() },
      })
      if (aiReplyLooksLikeUnconfirmedAnswer(finalText)) {
        finalText = buildUncertaintyHandoffMessage(context.tenant.name)
      }
      const resolvedOut = resolveMenuPlaceholders(
        finalText || buildUncertaintyHandoffMessage(context.tenant.name),
        publicMenuUrl
      )
      await escalateIfUncertaintyOrEmptyAiReply({
        tenantId: input.tenantId,
        contactId: input.contactId,
        outboundText: resolvedOut,
        userMessage: input.userMessage,
        orderId: activeOrderIdForPanel,
      })
      return resolvedOut
    }

    for (const call of toolCalls) {
      const toolName = call?.function?.name
      const toolArgs = call?.function?.arguments
      const toolResult = await runAiTool(toolName, toolArgs, {
        tenantId: input.tenantId,
        tenantSlug: context.tenant.slug,
        contactId: input.contactId,
        sessionId: session.id,
        currentUserMessage: input.userMessage,
        lastOutboundMessage: lastOutboundMessage?.body || undefined,
      })

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        name: toolName,
        content: JSON.stringify(toolResult),
      })
    }
  }

  await prisma.whatsAppAiSession.update({
    where: { id: session.id },
    data: { lastAssistantAt: new Date() },
  })
  const resolvedFallback = resolveMenuPlaceholders(
    `${buildUncertaintyHandoffMessage(context.tenant.name)}\n\n` + `Cardápio digital: ${publicMenuUrl}`,
    publicMenuUrl
  )
  await escalateIfUncertaintyOrEmptyAiReply({
    tenantId: input.tenantId,
    contactId: input.contactId,
    outboundText: resolvedFallback,
    userMessage: input.userMessage,
    orderId: activeOrderIdForPanel,
  })
  return resolvedFallback
}

export function buildInstabilityMessage(tenantName: string): string {
  return `Estamos com uma instabilidade temporária no atendimento automático da *${tenantName}* agora. ` +
    `Em instantes voltamos ao normal. Enquanto isso, você pode usar o cardápio digital para finalizar seu pedido.`
}

export function buildCheckoutSummaryMessage(input: {
  items: Array<{ productName: string; quantity: number; unitPrice: number }>
  checkoutUrl: string
}) {
  const lines = input.items.map((item) => `- ${item.quantity}x ${item.productName} (R$ ${formatMoney(item.unitPrice)})`)
  return [
    'Perfeito! Seu pedido foi montado:',
    ...lines,
    '',
    `Finalize aqui: ${input.checkoutUrl}`,
  ].join('\n')
}

