import { NextRequest, NextResponse } from 'next/server'
import { createHmac } from 'crypto'
import { prisma } from '@/lib/prisma/client'
import { markOrderPaidAndMoveToPreparing, runAfterOnlinePaymentConfirmed } from '@/lib/payments/order-paid-flow'
import {
  getMercadoPagoPayment,
  getOrderIdFromMercadoPagoPayment,
  resolveMercadoPagoCredentials,
} from '@/lib/payments/mercado-pago'
import { activateTenantSubscriptionByCycle, type SubscriptionCycle } from '@/lib/subscriptions/activate-plan'
import { tryFulfillStudioCreditsPayment } from '@/lib/studio/fulfill-studio-credits'
import { reverseTenantReferralRewardForPayment } from '@/lib/referrals/tenant-referral-rewards'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolvePlatformMasterAccessToken,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'

async function onPaymentConfirmed(orderId: string) {
  await runAfterOnlinePaymentConfirmed(orderId)
}

/**
 * Atalho mais rápido: usa o user_id enviado pelo MP no body do webhook.
 * O user_id é o ID da conta MP do lojista — se estiver salvo em config.mpUserId,
 * identifica o tenant diretamente sem nenhuma iteração.
 */
async function fetchMercadoPagoPaymentByMpUserId(mpUserId: string, paymentId: string) {
  const gatewayConfig = await prisma.paymentGatewayConfig.findFirst({
    where: {
      gateway: 'MERCADO_PAGO',
      isActive: true,
      config: {
        path: ['mpUserId'],
        equals: mpUserId,
      },
    },
    select: { tenantId: true },
  })
  if (!gatewayConfig) return null
  const credentials = await resolveMercadoPagoCredentials(gatewayConfig.tenantId)
  if (!credentials.ok) return null
  try {
    const payment = await getMercadoPagoPayment(credentials.data.accessToken, paymentId)
    if (payment?.id) return payment
  } catch {
    // fallback para outros métodos
  }
  return null
}

/**
 * Atalho rápido: busca o tenantId a partir do paymentId gravado nas internalNotes do pedido.
 * Evita iterar todos os tenants (O(n)) quando o pagamento pertence a um tenant com credenciais próprias.
 * Retorna o pagamento já autenticado se encontrar; null caso contrário.
 */
async function fetchMercadoPagoPaymentByOrderNotes(paymentId: string) {
  const order = await prisma.order.findFirst({
    where: {
      internalNotes: { contains: `payment=${paymentId}` },
    },
    select: { id: true, tenantId: true },
  })
  if (!order) return null
  const credentials = await resolveMercadoPagoCredentials(order.tenantId)
  if (!credentials.ok) return null
  try {
    const payment = await getMercadoPagoPayment(credentials.data.accessToken, paymentId)
    if (payment?.id) return payment
  } catch {
    // fallback para iteração completa abaixo
  }
  return null
}

async function fetchMercadoPagoPaymentAcrossTenants(paymentId: string, mpUserId?: string | null) {
  // 1. Fast-path: user_id do MP → identifica o tenant em 1 query (O(1))
  if (mpUserId) {
    const byUserId = await fetchMercadoPagoPaymentByMpUserId(mpUserId, paymentId)
    if (byUserId) return byUserId
  }

  // 2. Token da plataforma (conta centralizadora)
  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  const platformToken = resolvePlatformMasterAccessToken(stored)
  const subscriptionToken = resolveSubscriptionMasterAccessToken(stored)
  if (platformToken) {
    try {
      const payment = await getMercadoPagoPayment(platformToken, paymentId)
      if (payment?.id) return payment
    } catch {
      // tenta atalho por notes abaixo
    }
  }
  if (subscriptionToken && subscriptionToken !== platformToken) {
    try {
      const payment = await getMercadoPagoPayment(subscriptionToken, paymentId)
      if (payment?.id) return payment
    } catch {
      // tenta atalho por notes abaixo
    }
  }

  // 3. Atalho por internalNotes: busca pedido que tem payment=<id> salvo
  const byNotes = await fetchMercadoPagoPaymentByOrderNotes(paymentId)
  if (byNotes) return byNotes

  // 4. Fallback: itera todos os tenants (pagamentos antigos sem mpUserId nem notes)
  const configs = await prisma.paymentGatewayConfig.findMany({
    where: {
      gateway: 'MERCADO_PAGO',
      isActive: true,
    },
    select: { tenantId: true },
    take: 500,
  })

  const triedTokens = new Set<string>()
  for (const cfg of configs) {
    const credentials = await resolveMercadoPagoCredentials(cfg.tenantId)
    if (!credentials.ok) continue
    if (triedTokens.has(credentials.data.accessToken)) continue
    triedTokens.add(credentials.data.accessToken)
    try {
      const payment = await getMercadoPagoPayment(credentials.data.accessToken, paymentId)
      if (payment?.id) return payment
    } catch {
      continue
    }
  }
  return null
}

function parseMercadoPagoSignature(headerValue: string | null) {
  if (!headerValue) return { ts: null as string | null, v1: null as string | null }
  const parts = headerValue.split(',').map((p) => p.trim())
  let ts: string | null = null
  let v1: string | null = null
  for (const part of parts) {
    const [key, value] = part.split('=')
    if (key === 'ts') ts = value || null
    if (key === 'v1') v1 = value || null
  }
  return { ts, v1 }
}

function validateMercadoPagoSignature(params: {
  signatureHeader: string | null
  requestId: string | null
  dataId: string
  webhookSecret: string | null
}) {
  if (!params.webhookSecret) return true
  // Alguns eventos podem chegar sem assinatura/header; não bloquear processamento nesses casos.
  if (!params.signatureHeader) return true
  const { ts, v1 } = parseMercadoPagoSignature(params.signatureHeader)
  if (!ts || !v1) return false
  const requestIdPart = params.requestId || ''
  const manifest = `id:${params.dataId};request-id:${requestIdPart};ts:${ts};`
  const generated = createHmac('sha256', params.webhookSecret).update(manifest).digest('hex')
  return generated.toLowerCase() === v1.toLowerCase()
}

function extractPaymentId(raw: unknown): string {
  const value = String(raw || '').trim()
  if (!value) return ''
  const lastPart = value.split('/').pop() || ''
  const clean = lastPart.split('?')[0]
  return clean.replace(/\D/g, '')
}

const SUBSCRIPTION_TIER_VALUES = ['STARTER', 'GROWTH', 'MASTER'] as const

function parseSubscriptionReference(
  value: unknown
): { tenantId: string; cycle: SubscriptionCycle; tier?: (typeof SUBSCRIPTION_TIER_VALUES)[number] } | null {
  const raw = String(value || '').trim()
  let rest = ''
  if (raw.startsWith('subs:')) rest = raw.slice(5)
  else if (raw.startsWith('subs-rec:')) rest = raw.slice('subs-rec:'.length)
  else if (raw.startsWith('subs-first:')) rest = raw.slice('subs-first:'.length)
  else return null
  const parts = rest.split(':')
  if (parts.length < 3) return null
  const tenantId = parts[0]
  if (!tenantId) return null

  let cycle: string
  let tier: (typeof SUBSCRIPTION_TIER_VALUES)[number] | undefined
  if (
    parts.length >= 4 &&
    SUBSCRIPTION_TIER_VALUES.includes(parts[1] as (typeof SUBSCRIPTION_TIER_VALUES)[number])
  ) {
    tier = parts[1] as (typeof SUBSCRIPTION_TIER_VALUES)[number]
    cycle = parts[2]
  } else {
    cycle = parts[1]
  }

  if (cycle !== 'monthly' && cycle !== 'quarterly' && cycle !== 'annual') return null
  return { tenantId, cycle, tier }
}

function extractPreapprovalId(payment: any): string | null {
  const candidates = [
    payment?.preapproval_id,
    payment?.preapproval?.id,
    payment?.metadata?.preapproval_id,
    payment?.point_of_interaction?.transaction_data?.subscription_id,
  ]
  for (const candidate of candidates) {
    const parsed = extractPaymentId(candidate)
    if (parsed) return parsed
  }
  return null
}

async function resolveSubscriptionReferenceFromPayment(payment: any) {
  const directRef =
    parseSubscriptionReference(payment?.external_reference) ||
    parseSubscriptionReference(payment?.metadata?.external_reference) ||
    parseSubscriptionReference(payment?.description)
  if (directRef) return directRef

  const preapprovalId = extractPreapprovalId(payment)
  if (!preapprovalId) return null

  // Primeiro: tenta via API do MP (busca o preapproval para pegar seu external_reference)
  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  const subscriptionToken =
    resolveSubscriptionMasterAccessToken(stored) || resolvePlatformMasterAccessToken(stored)
  if (subscriptionToken) {
    try {
      const preapproval = await fetchMercadoPagoPreapproval(subscriptionToken, preapprovalId)
      const fromApi = parseSubscriptionReference(preapproval?.external_reference)
      if (fromApi) return fromApi
    } catch (err) {
      console.warn('[payment/webhook] Falha ao resolver referência via preapproval API:', err)
    }
  }

  // Fallback: busca no AuditLog o preapprovalId que foi salvo quando criamos o preapproval.
  // Isso garante que renovações recorrentes sem external_reference parseável ainda ativem o plano.
  try {
    const auditEntry = await prisma.auditLog.findFirst({
      where: {
        entityType: 'SUBSCRIPTION_PREAPPROVAL_CREATED',
        entityId: preapprovalId,
      },
      select: { tenantId: true, changes: true },
    })
    if (auditEntry?.tenantId && auditEntry.changes) {
      const changes = auditEntry.changes as Record<string, unknown>
      const cycle = String(changes.cycle || '')
      if (cycle === 'monthly' || cycle === 'quarterly' || cycle === 'annual') {
        console.log(`[payment/webhook] Resolved via AuditLog fallback: preapproval=${preapprovalId} tenant=${auditEntry.tenantId} cycle=${cycle}`)
        return { tenantId: auditEntry.tenantId, cycle: cycle as SubscriptionCycle }
      }
    }
  } catch (err) {
    console.warn('[payment/webhook] Falha ao buscar AuditLog para preapproval fallback:', err)
  }

  return null
}

async function fetchMercadoPagoPreapproval(accessToken: string, preapprovalId: string) {
  const response = await fetch(`https://api.mercadopago.com/preapproval/${preapprovalId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
  })
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    throw new Error(`Falha ao consultar preapproval (${response.status}): ${raw.slice(0, 200)}`)
  }
  return response.json()
}

export async function POST(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const body = await request.json().catch(() => ({}))
    const type =
      body?.type ||
      body?.topic ||
      url.searchParams.get('type') ||
      url.searchParams.get('topic')
    const bodyPaymentId = extractPaymentId(body?.data?.id || body?.resource)
    const queryPaymentId = extractPaymentId(url.searchParams.get('data.id') || url.searchParams.get('id'))
    const paymentId = String(bodyPaymentId || queryPaymentId || '').trim()
    const signatureHeader = request.headers.get('x-signature')
    const requestId = request.headers.get('x-request-id')
    // O MP envia user_id no body = ID da conta MP do lojista (permite lookup direto do tenant)
    const mpUserId = body?.user_id ? String(body.user_id) : null
    let orderId: string | null = null

    if (type === 'payment' && paymentId) {
      const payment = await fetchMercadoPagoPaymentAcrossTenants(paymentId, mpUserId)
      orderId = getOrderIdFromMercadoPagoPayment(payment || {})
      const paymentStatus = String(payment?.status || '').toLowerCase()
      const subscriptionRef = await resolveSubscriptionReferenceFromPayment(payment)

      if (orderId) {
        const orderForValidation = await prisma.order.findUnique({
          where: { id: orderId },
          select: { tenantId: true, total: true },
        })
        if (!orderForValidation) {
          return NextResponse.json({ received: true, ignored: true, reason: 'order_not_found' })
        }
        const mpAmount = Number(payment?.transaction_amount)
        if (payment && Number.isFinite(mpAmount) && Math.abs(mpAmount - orderForValidation.total) > 0.02) {
          return NextResponse.json({ received: true, ignored: true, reason: 'amount_mismatch' })
        }
        const credentials = await resolveMercadoPagoCredentials(orderForValidation.tenantId)
        if (
          credentials.ok &&
          !validateMercadoPagoSignature({
            signatureHeader,
            requestId,
            dataId: paymentId,
            webhookSecret: credentials.data.webhookSecret,
          })
        ) {
          return NextResponse.json({ error: 'Assinatura de webhook inválida' }, { status: 401 })
        }

        if (paymentStatus === 'approved') {
          await markOrderPaidAndMoveToPreparing(orderId)
          await onPaymentConfirmed(orderId)
        } else if (paymentStatus === 'refunded') {
          await prisma.order.update({
            where: { id: orderId },
            data: { paymentStatus: 'refunded' },
          })
        } else if (['rejected', 'cancelled', 'charged_back'].includes(paymentStatus)) {
          await prisma.order.update({
            where: { id: orderId },
            data: { paymentStatus: 'failed' },
          })
        } else {
          await prisma.order.update({
            where: { id: orderId },
            data: { paymentStatus: 'pending' },
          })
        }
      }

      if (subscriptionRef) {
        if (paymentStatus === 'approved') {
          await activateTenantSubscriptionByCycle(
            subscriptionRef.tenantId,
            subscriptionRef.cycle,
            paymentId || undefined,
            subscriptionRef.tier ?? undefined
          )
        } else if (paymentId && ['refunded', 'charged_back', 'cancelled', 'rejected'].includes(paymentStatus)) {
          await reverseTenantReferralRewardForPayment(paymentId)
        }
      }

      if (paymentStatus === 'approved' && payment) {
        try {
          await tryFulfillStudioCreditsPayment(payment)
        } catch (e) {
          console.error('[payment/webhook] Studio créditos:', e)
          throw e
        }
      }
    }

    if (type === 'preapproval') {
      const preapprovalId = extractPaymentId(body?.data?.id || url.searchParams.get('data.id') || body?.id)
      if (preapprovalId) {
        const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
        const subscriptionToken =
          resolveSubscriptionMasterAccessToken(stored) || resolvePlatformMasterAccessToken(stored)
        if (subscriptionToken) {
          try {
            const preapproval = await fetchMercadoPagoPreapproval(subscriptionToken, preapprovalId)
            const subscriptionRef = parseSubscriptionReference(preapproval?.external_reference)
            const status = String(preapproval?.status || '').toLowerCase()
            // Não ativar plano apenas com status de preapproval.
            // A ativação deve ocorrer no evento de pagamento aprovado.
            if (subscriptionRef && status) {
              // noop: mantemos leitura para auditoria futura
            }
          } catch (err) {
            console.warn('[payment/webhook] Falha ao processar preapproval:', err)
          }
        }
      }
    }

    // Webhook do Stripe
    if (type === 'payment_intent.succeeded') {
      const paymentIntent = body?.data?.object
      orderId = paymentIntent.metadata?.orderId

      if (orderId) {
        await markOrderPaidAndMoveToPreparing(orderId)
        await onPaymentConfirmed(orderId)
      }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Erro ao processar webhook:', error)
    return NextResponse.json(
      { error: 'Erro ao processar webhook' },
      { status: 500 }
    )
  }
}


