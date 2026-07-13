/**
 * Recuperador de conversas: cliente parou de responder após o atendente (com carrinho ativo).
 * Envia mensagem com cupom de incentivo configurado na loja.
 */
import { CouponType, Prisma, WhatsAppAiCartStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import { buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import { expandContactIdsForWelcomeDetection } from '@/lib/whatsapp/first-contact-welcome'
import { formatCurrency } from '@/lib/utils/format'
import { dispatchMessageIntervalMs, sleep } from '@/lib/marketing/disparos-safety'
import { parseMarketingDisparosSettings } from '@/lib/marketing/disparos-types'
import { agentDisplayName } from '@/lib/whatsapp/agent-settings'
import { brandFromStorePhrase, normalizeBrandArticlePreposition } from '@/lib/menu/brand-article'

export const WA_PREF_CONVERSATION_RECOVERY_AT = '_waConversationRecoveryAt'
export const WA_PREF_CONVERSATION_RECOVERY_COUPON = '_waConversationRecoveryCoupon'

const RECOVERY_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000
const MAX_SESSION_AGE_MS = 36 * 60 * 60 * 1000
const PREF_HUMAN_HANDOFF = 'whatsappHumanHandoff'

function parsePrefs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { ...(raw as Record<string, unknown>) }
  return {}
}

function normalizePhone(phone: string): string {
  let p = String(phone).replace(/\D/g, '')
  if (p.startsWith('0')) p = p.slice(1)
  if (!p.startsWith('55') && p.length >= 10) p = `55${p}`
  return p
}

function couponDiscountLabel(type: CouponType, value: number): string {
  if (type === CouponType.PERCENTAGE) return `${value}% de desconto`
  return `${formatCurrency(value)} de desconto`
}

async function isHumanHandoff(tenantId: string, contactId: string): Promise<boolean> {
  const expanded = await expandContactIdsForWelcomeDetection(tenantId, contactId)
  for (const cid of expanded) {
    const mem = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    if (parsePrefs(mem?.preferences)[PREF_HUMAN_HANDOFF] === true) return true
  }
  return false
}

async function recoverySentRecently(tenantId: string, contactId: string): Promise<boolean> {
  const expanded = await expandContactIdsForWelcomeDetection(tenantId, contactId)
  const since = Date.now() - RECOVERY_COOLDOWN_MS
  for (const cid of expanded) {
    const mem = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { preferences: true },
    })
    const raw = parsePrefs(mem?.preferences)[WA_PREF_CONVERSATION_RECOVERY_AT]
    if (typeof raw === 'string') {
      const t = Date.parse(raw)
      if (!Number.isNaN(t) && t >= since) return true
    }
  }
  return false
}

async function hasOrderSince(tenantId: string, contactId: string, since: Date): Promise<boolean> {
  const mem = await prisma.whatsAppCustomerMemory.findUnique({
    where: { tenantId_contactId: { tenantId, contactId } },
    select: { phone: true },
  })
  const phone = mem?.phone || contactId
  const digits = normalizePhone(phone)
  const orders = await prisma.order.findMany({
    where: {
      tenantId,
      createdAt: { gte: since },
      status: { not: 'CANCELLED' },
      customerPhone: { not: null },
    },
    select: { customerPhone: true },
    take: 40,
  })
  return orders.some((o) => o.customerPhone && normalizePhone(o.customerPhone) === digits)
}

async function persistRecoverySent(
  tenantId: string,
  contactId: string,
  couponCode: string
): Promise<void> {
  const expanded = await expandContactIdsForWelcomeDetection(tenantId, contactId)
  const at = new Date().toISOString()
  for (const cid of expanded) {
    const existing = await prisma.whatsAppCustomerMemory.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: cid } },
      select: { id: true, preferences: true },
    })
    const prefs = parsePrefs(existing?.preferences)
    prefs[WA_PREF_CONVERSATION_RECOVERY_AT] = at
    prefs[WA_PREF_CONVERSATION_RECOVERY_COUPON] = couponCode
    if (existing) {
      await prisma.whatsAppCustomerMemory.update({
        where: { id: existing.id },
        data: { preferences: prefs as Prisma.InputJsonValue },
      })
    } else {
      await prisma.whatsAppCustomerMemory.create({
        data: {
          tenantId,
          contactId: cid,
          preferences: prefs as Prisma.InputJsonValue,
        },
      })
    }
  }
}

export const MIN_WHATSAPP_RECOVERY_IDLE_MINUTES = 10
export const MAX_WHATSAPP_RECOVERY_IDLE_MINUTES = 180
export const DEFAULT_WHATSAPP_RECOVERY_IDLE_MINUTES = 10

export function sanitizeWhatsappRecoveryIdleMinutes(value: unknown): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return DEFAULT_WHATSAPP_RECOVERY_IDLE_MINUTES
  return Math.max(
    MIN_WHATSAPP_RECOVERY_IDLE_MINUTES,
    Math.min(MAX_WHATSAPP_RECOVERY_IDLE_MINUTES, n)
  )
}

export function buildRecoveryMessage(input: {
  storeName: string
  agentName: string
  brandArticlePreposition?: string | null
  couponCode: string
  discountLabel: string
  menuUrl: string
  hadCart: boolean
}): string {
  const agent = agentDisplayName(input.agentName, input.storeName)
  const storePhrase = brandFromStorePhrase(
    input.storeName,
    normalizeBrandArticlePreposition(input.brandArticlePreposition)
  )
  const contextLine = input.hadCart
    ? `Vi que você estava montando seu pedido ${storePhrase} e a conversa parou por aqui 😊`
    : `Vi que você entrou em contato ${storePhrase} e ainda não finalizou seu pedido 😊`

  return (
    `Oi! Sou *${agent}*, ${storePhrase}.\n\n` +
    `${contextLine}\n\n` +
    `Separei o cupom *${input.couponCode}* pra você — ${input.discountLabel}!\n\n` +
    `É só acessar o cardápio e usar na hora de fechar:\n${input.menuUrl}`
  )
}

type RecoveryTenantRow = {
  id: string
  name: string
  slug: string
  whatsappRecoveryCouponId: string | null
  whatsappRecoveryIdleMinutes: number | null
  whatsappAgentName: string | null
  brandArticlePreposition: string | null
  marketingDisparosSettings: unknown
}

const RECOVERY_TENANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  whatsappRecoveryCouponId: true,
  whatsappRecoveryIdleMinutes: true,
  whatsappAgentName: true,
  brandArticlePreposition: true,
  marketingDisparosSettings: true,
} as const

const RECOVERY_TENANT_WHERE = {
  whatsappEnabled: true,
  whatsappBotActive: true,
  whatsappRecoveryEnabled: true,
  whatsappRecoveryCouponId: { not: null },
  whatsappClientId: { not: null },
  whatsappBotToken: { not: null },
} as const

const DEFAULT_RECOVERY_MAX_SENDS_PER_RUN = 15

/** Recuperação de carrinho/conversa apenas da loja informada (isolado por tenant). */
export async function processConversationRecoveryForTenant(
  tenantId: string,
  options?: { maxSends?: number }
): Promise<{
  sent: number
  skipped: number
  errors: number
}> {
  const tenant = await prisma.tenant.findFirst({
    where: { id: tenantId, ...RECOVERY_TENANT_WHERE },
    select: RECOVERY_TENANT_SELECT,
  })
  if (!tenant?.whatsappRecoveryCouponId) {
    return { sent: 0, skipped: 0, errors: 0 }
  }
  return runConversationRecoveryForTenant(tenant, options)
}

/** Cron global: processa cada loja de forma independente (sem misturar contatos). */
export async function processConversationRecovery(): Promise<{
  sent: number
  skipped: number
  errors: number
}> {
  const tenants = await prisma.tenant.findMany({
    where: RECOVERY_TENANT_WHERE,
    select: RECOVERY_TENANT_SELECT,
    take: 200,
  })

  let sent = 0
  let skipped = 0
  let errors = 0
  for (const tenant of tenants) {
    const r = await runConversationRecoveryForTenant(tenant, {
      maxSends: DEFAULT_RECOVERY_MAX_SENDS_PER_RUN,
    })
    sent += r.sent
    skipped += r.skipped
    errors += r.errors
  }
  return { sent, skipped, errors }
}

async function runConversationRecoveryForTenant(
  tenant: RecoveryTenantRow,
  options?: { maxSends?: number }
): Promise<{
  sent: number
  skipped: number
  errors: number
}> {
  const maxSends = Math.max(1, options?.maxSends ?? DEFAULT_RECOVERY_MAX_SENDS_PER_RUN)
  const dispatchSettings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
  const messageIntervalMs = dispatchMessageIntervalMs(dispatchSettings.messageIntervalSeconds)
  const now = Date.now()
  let sent = 0
  let skipped = 0
  let errors = 0

  const couponId = tenant.whatsappRecoveryCouponId!
  const coupon = await prisma.coupon.findFirst({
    where: { id: couponId, tenantId: tenant.id, status: 'ACTIVE' },
  })
  if (!coupon) {
    return { sent: 0, skipped: 1, errors: 0 }
  }
  if (coupon.validUntil && coupon.validUntil < new Date()) {
    return { sent: 0, skipped: 1, errors: 0 }
  }
  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit) {
    return { sent: 0, skipped: 1, errors: 0 }
  }

  const idleMin = sanitizeWhatsappRecoveryIdleMinutes(tenant.whatsappRecoveryIdleMinutes)
  const idleCutoff = new Date(now - idleMin * 60 * 1000)
  const sessionMinAge = new Date(now - MAX_SESSION_AGE_MS)

  const sessions = await prisma.whatsAppAiSession.findMany({
    where: {
      tenantId: tenant.id,
      lastUserMessageAt: { not: null, lte: idleCutoff, gte: sessionMinAge },
      lastAssistantAt: { not: null, lte: idleCutoff, gte: sessionMinAge },
    },
    select: {
      contactId: true,
      lastUserMessageAt: true,
      lastAssistantAt: true,
      carts: {
        where: { status: { in: [WhatsAppAiCartStatus.ACTIVE, WhatsAppAiCartStatus.CHECKOUT_READY] } },
        select: { id: true },
        take: 1,
      },
    },
    take: 80,
  })

  const discountLabel = couponDiscountLabel(coupon.type, coupon.value)

  for (const session of sessions) {
    if (sent >= maxSends) break

    if (
      session.lastUserMessageAt &&
      session.lastAssistantAt &&
      session.lastUserMessageAt >= session.lastAssistantAt
    ) {
      skipped++
      continue
    }
    if (await isHumanHandoff(tenant.id, session.contactId)) {
      skipped++
      continue
    }
    if (await recoverySentRecently(tenant.id, session.contactId)) {
      skipped++
      continue
    }
    const since = session.lastUserMessageAt ?? session.lastAssistantAt ?? sessionMinAge
    if (await hasOrderSince(tenant.id, session.contactId, since)) {
      skipped++
      continue
    }

    const menuUrl = buildMenuUrlWithWhatsAppPhone(tenant.slug, session.contactId)
    const message = buildRecoveryMessage({
      storeName: tenant.name,
      agentName: tenant.whatsappAgentName ?? '',
      brandArticlePreposition: tenant.brandArticlePreposition,
      couponCode: coupon.code,
      discountLabel,
      menuUrl,
      hadCart: session.carts.length > 0,
    })

    try {
      const result = await sendWhatsAppMessage(tenant.id, session.contactId, message, {
        delay: 0,
        splitLongMessages: true,
      })
      if (result.success) {
        await persistRecoverySent(tenant.id, session.contactId, coupon.code)
        sent++
      } else {
        errors++
      }
    } catch {
      errors++
    }

    await sleep(messageIntervalMs)
  }

  return { sent, skipped, errors }
}

/** Estatísticas de vendas recuperadas (pedidos que usaram o cupom de incentivo). */
export async function getConversationRecoveryStats(tenantId: string): Promise<{
  recoveredCount: number
  recoveredValue: number
  coupon: {
    id: string
    code: string
    type: CouponType
    value: number
    minOrderValue: number | null
    usageLimit: number | null
    usageCount: number
    validUntil: string | null
  } | null
  enabled: boolean
  idleMinutes: number
}> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      whatsappRecoveryEnabled: true,
      whatsappRecoveryCouponId: true,
      whatsappRecoveryIdleMinutes: true,
    },
  })
  if (!tenant) {
    return {
      recoveredCount: 0,
      recoveredValue: 0,
      coupon: null,
      enabled: true,
      idleMinutes: DEFAULT_WHATSAPP_RECOVERY_IDLE_MINUTES,
    }
  }

  let coupon: Awaited<ReturnType<typeof prisma.coupon.findFirst>> = null
  if (tenant.whatsappRecoveryCouponId) {
    coupon = await prisma.coupon.findFirst({
      where: { id: tenant.whatsappRecoveryCouponId, tenantId },
    })
  }

  let recoveredCount = 0
  let recoveredValue = 0
  if (coupon) {
    const usages = await prisma.couponUsage.findMany({
      where: { couponId: coupon.id },
      select: {
        discountAmount: true,
        order: { select: { total: true, status: true } },
      },
    })
    const valid = usages.filter((u) => u.order.status !== 'CANCELLED')
    recoveredCount = valid.length
    recoveredValue = valid.reduce((sum, u) => sum + (u.order.total ?? 0), 0)
  }

  return {
    recoveredCount,
    recoveredValue,
    enabled: tenant.whatsappRecoveryEnabled,
    idleMinutes: sanitizeWhatsappRecoveryIdleMinutes(tenant.whatsappRecoveryIdleMinutes),
    coupon: coupon
      ? {
          id: coupon.id,
          code: coupon.code,
          type: coupon.type,
          value: coupon.value,
          minOrderValue: coupon.minOrderValue,
          usageLimit: coupon.usageLimit,
          usageCount: coupon.usageCount,
          validUntil: coupon.validUntil?.toISOString() ?? null,
        }
      : null,
  }
}

/** Fim do mês atual (cupom recuperador: 1 uso por cliente no mês via userUsageLimit). */
export function endOfCurrentMonth(): Date {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
}
