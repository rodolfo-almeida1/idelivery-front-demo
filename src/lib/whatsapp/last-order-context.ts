import { OrderStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  buildBrazilOrderPhoneDigitVariants,
  getBrazilPhoneDigitsForPublicUrl,
  normalizeDigits,
  normalizeToBrazilPhoneDigitsForUrl,
} from '@/lib/utils/brazil-phone'
import { rememberNotifiedOrderForPhone } from '@/lib/whatsapp/integration-outbound-dedup'
import {
  buildOrderWhatsAppMatchValues,
  findLatestOrderIdLinkedToWhatsAppSession,
  tryLoadOrderFromWhatsAppSession,
} from '@/lib/whatsapp/session-order-link'

const lastOrderInclude = {
  items: {
    include: {
      product: { select: { id: true, name: true } },
      variants: true,
      extras: true,
    },
  },
} as const

export type LastOrderForContact = Prisma.OrderGetPayload<{ include: typeof lastOrderInclude }>

const ACTIVE_ORDER_PIPELINE: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
]

/** Mesma janela de `get_order_status` no tools — vínculo sessão↔pedido pode ser mais antigo que 96h. */
const WA_SESSION_ACTIVE_ORDER_MAX_MS = 30 * 24 * 60 * 60 * 1000

/** Pedido ainda em análise / cozinha / rota (não entregue nem cancelado). */
export function isWhatsAppOrderStillInKitchenPipeline(status: OrderStatus | string): boolean {
  return ACTIVE_ORDER_PIPELINE.includes(status as OrderStatus)
}

/**
 * Pedido ainda em fila (análise → produção → entrega) para vincular avisos do WhatsApp ao card certo no painel.
 */
export async function fetchActiveOrderIdForWhatsAppContact(
  tenantId: string,
  contactId: string
): Promise<string | null> {
  const waMatchVals = await buildOrderWhatsAppMatchValues(tenantId, contactId)
  if (waMatchVals.length) {
    const hit = await prisma.order.findFirst({
      where: {
        tenantId,
        status: { in: ACTIVE_ORDER_PIPELINE },
        sourceWhatsAppContactId: { in: waMatchVals },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    if (hit) return hit.id
  }

  const hints: string[] = []
  const fromWa = getBrazilPhoneDigitsForPublicUrl(contactId)
  if (fromWa) hints.push(fromWa)

  const mem = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { phone: true },
  })
  if (mem?.phone?.trim()) hints.push(mem.phone.trim())

  const phoneVariants = new Set<string>()
  for (const h of hints) {
    for (const v of buildBrazilOrderPhoneDigitVariants(h)) phoneVariants.add(v)
  }

  if (phoneVariants.size > 0) {
    const recent = await prisma.order.findMany({
      where: { tenantId, status: { in: ACTIVE_ORDER_PIPELINE } },
      orderBy: { createdAt: 'desc' },
      take: 120,
      select: { id: true, customerPhone: true },
    })

    for (const o of recent) {
      for (const v of buildBrazilOrderPhoneDigitVariants(o.customerPhone || '')) {
        if (phoneVariants.has(v)) return o.id
      }
    }
  }

  // Mesma família de fallbacks de `get_order_status`: pedido ligado na sessão IA / notificações.
  const fromSession = await tryLoadOrderFromWhatsAppSession(
    tenantId,
    contactId,
    { id: true, status: true },
    WA_SESSION_ACTIVE_ORDER_MAX_MS
  )
  if (fromSession && isWhatsAppOrderStillInKitchenPipeline(fromSession.status)) {
    return fromSession.id
  }

  const linkedId = await findLatestOrderIdLinkedToWhatsAppSession(tenantId, contactId)
  if (linkedId) {
    const linked = await prisma.order.findFirst({
      where: { id: linkedId, tenantId, status: { in: ACTIVE_ORDER_PIPELINE } },
      select: { id: true },
    })
    if (linked) return linked.id
  }

  return null
}

/**
 * Último pedido não cancelado do cliente, alinhado ao cardápio digital (mesma lógica de /api/checkout/last-order).
 */
export async function fetchLastRealOrderForContact(
  tenantId: string,
  contactId: string
): Promise<LastOrderForContact | null> {
  const waMatchVals = await buildOrderWhatsAppMatchValues(tenantId, contactId)
  if (waMatchVals.length) {
    const hit = await prisma.order.findFirst({
      where: {
        tenantId,
        status: { not: 'CANCELLED' },
        sourceWhatsAppContactId: { in: waMatchVals },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    if (hit) {
      const order = await prisma.order.findFirst({
        where: { id: hit.id },
        include: lastOrderInclude,
      })
      return order
    }
  }

  const hints: string[] = []
  const fromWa = getBrazilPhoneDigitsForPublicUrl(contactId)
  if (fromWa) hints.push(fromWa)

  const mem = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { phone: true },
  })
  if (mem?.phone?.trim()) {
    hints.push(mem.phone.trim())
  }

  const phoneVariants = new Set<string>()
  for (const h of hints) {
    for (const v of buildBrazilOrderPhoneDigitVariants(h)) phoneVariants.add(v)
  }
  if (phoneVariants.size === 0) return null

  // Raw SQL: normalize stored customerPhone (strip non-digits) before comparing
  type IdRow = { id: string }
  const pv = [...phoneVariants]
  const matched = await prisma.$queryRaw<IdRow[]>(Prisma.sql`
    SELECT id FROM orders
    WHERE "tenantId" = ${tenantId}
    AND status != 'CANCELLED'
    AND REGEXP_REPLACE("customerPhone", '[^0-9]', '', 'g') IN (${Prisma.join(pv.map((v) => Prisma.sql`${v}`))})
    ORDER BY "createdAt" DESC
    LIMIT 1`)

  if (!matched.length) return null

  const order = await prisma.order.findFirst({
    where: { id: matched[0].id },
    include: lastOrderInclude,
  })
  return order
}

/** Uma linha legível do item (nome, variações, extras, observação). */
export function formatOrderItemLineLabel(item: LastOrderForContact['items'][0]): string {
  const base = item.product?.name || 'Item'
  const v = (item.variants || []).map((x) => x.name).filter(Boolean)
  const e = (item.extras || []).map((x) => x.name).filter(Boolean)
  const bits = [...v, ...e]
  const extra = bits.length ? ` (${bits.join(', ')})` : ''
  const note = item.notes?.trim() ? ` — obs: ${item.notes.trim()}` : ''
  return `${item.quantity}x ${base}${extra}${note}`
}

/** Há pedido anterior com itens repetíveis (produto vinculado). */
export function hasRepeatableLastOrder(order: LastOrderForContact | null): boolean {
  return !!(order?.items?.length && order.items.some((i) => Boolean(i.productId)))
}

/** Resumo curto para mensagem automática (webhook). */
export function formatShortOrderSummary(order: LastOrderForContact, maxLen = 220): string {
  const lines = order.items.map(formatOrderItemLineLabel)
  const total = Number(order.total || 0).toFixed(2).replace('.', ',')
  let text = `${lines.join('; ')} — total R$ ${total}`
  if (text.length > maxLen) text = `${text.slice(0, maxLen - 1)}…`
  return text
}

/** Bloco de sistema para o modelo — não inventar itens além deste pedido. */
export function buildLastOrderSystemPrompt(order: LastOrderForContact): string {
  const lines = order.items.map((i) => `• ${formatOrderItemLineLabel(i)}`)
  const total = Number(order.total || 0).toFixed(2).replace('.', ',')
  const when = order.createdAt.toISOString()
  return [
    'ÚLTIMO PEDIDO REGISTRADO NO SISTEMA (inclui pedidos feitos pelo cardápio digital/checkout):',
    `- Data de referência: ${when}`,
    `- Itens:`,
    ...lines,
    `- Total: R$ ${total}`,
    'PRIORIDADE: este é o último pedido registrado no sistema. Se algum bloco anterior citar outro "último pedido", ignore-o e use este.',
    'Se o cliente pedir repetir, use exatamente estes itens; preços atualizados são aplicados pelo sistema ao repetir.',
    'NÃO ofereça repetir pedido por conta própria de forma insistente. NÃO invente itens além desta lista.',
  ].join('\n')
}

type PastOrderJson = {
  date: string
  items: Array<{ name: string; qty: number; notes?: string }>
  total: number
  orderId?: string
  source?: string
}

/** Após pedido no site, espelha no WhatsAppCustomerMemory do mesmo telefone (quando existir sessão). */
export async function mergeCheckoutOrderIntoWhatsAppMemory(params: {
  tenantId: string
  customerPhone: string
  orderId: string
}): Promise<void> {
  const trimmedPhone = params.customerPhone.trim()
  const phoneVariantsList = buildBrazilOrderPhoneDigitVariants(trimmedPhone)
  if (phoneVariantsList.length === 0) return
  const phoneNorm = normalizeDigits(trimmedPhone)
  const phoneSuffix = (phoneNorm.length >= 8 ? phoneNorm : phoneVariantsList[0]!.replace(/\D/g, '')).slice(-8)

  const order = await prisma.order.findFirst({
    where: { id: params.orderId, tenantId: params.tenantId },
    include: {
      items: {
        include: {
          product: { select: { name: true } },
        },
      },
    },
  })
  if (!order || order.status === 'CANCELLED') return

  const mem = await prisma.whatsAppCustomerMemory.findFirst({
    where: {
      tenantId: params.tenantId,
      OR: [{ phone: { in: phoneVariantsList.slice(0, 40) } }, { contactId: { contains: phoneSuffix } }],
    },
    orderBy: { updatedAt: 'desc' },
  })
  if (!mem) return

  const past: PastOrderJson[] = Array.isArray(mem.pastOrders) ? (mem.pastOrders as PastOrderJson[]) : []
  if (past.some((p) => p.orderId === order.id)) return

  past.push({
    date: order.createdAt.toISOString(),
    items: order.items.map((i) => ({
      name: i.product?.name || 'Item',
      qty: i.quantity,
      notes: i.notes ?? undefined,
    })),
    total: Number(order.total),
    orderId: order.id,
    source: 'checkout',
  })
  const trimmed = past.slice(-20)

  await prisma.whatsAppCustomerMemory
    .update({
      where: { id: mem.id },
      data: {
        phone:
          phoneVariantsList.find((v) => v.startsWith('55') && v.length >= 12) ??
          phoneVariantsList[0] ??
          phoneNorm,
        pastOrders: trimmed as object[],
        orderCount: { increment: 1 },
        lastOrderAt: order.createdAt,
      },
    })
    .catch((err) => console.warn('[mergeCheckoutOrderIntoWhatsAppMemory]', err))

  await rememberNotifiedOrderForPhone(params.tenantId, trimmedPhone, order.id).catch(() => null)
}
