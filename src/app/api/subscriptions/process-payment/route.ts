import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { URLS } from '@/lib/constants/domains'
import {
  createMercadoPagoPaymentFromBrickForm,
  createMercadoPagoPixPayment,
} from '@/lib/payments/mercado-pago'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'
import { activateTenantSubscriptionByCycle, type SubscriptionCycle } from '@/lib/subscriptions/activate-plan'
import { prisma } from '@/lib/prisma/client'
import { AuditAction } from '@prisma/client'
import {
  normalizePublicBillingCycle,
  normalizeSubscriptionTier,
  subscriptionCheckoutTitle,
  tierChargeBrl,
} from '@/lib/constants/subscription-pricing'
import type { SubscriptionTier } from '@prisma/client'

type Cycle = SubscriptionCycle

const CYCLE_RECURRING: Record<Cycle, { frequency: number }> = {
  monthly: { frequency: 1 },
  quarterly: { frequency: 3 },
  annual: { frequency: 12 },
}

function addMonthsIso(months: number): string {
  const dt = new Date()
  dt.setMonth(dt.getMonth() + months)
  return dt.toISOString()
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const cycle = normalizePublicBillingCycle((body as { cycle?: unknown }).cycle)
    const tierFromBody = normalizeSubscriptionTier((body as { tier?: unknown }).tier)
    const formData = (body as { formData?: Record<string, unknown> }).formData || {}
    if (!cycle) return NextResponse.json({ error: 'Ciclo inválido' }, { status: 400 })

    const tenantRow = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { subscriptionTier: true },
    })
    const tier: SubscriptionTier = tierFromBody ?? tenantRow?.subscriptionTier ?? 'STARTER'

    const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
    const accessToken = resolveSubscriptionMasterAccessToken(stored)
    if (!accessToken) {
      return NextResponse.json({ error: 'Token de pagamento não configurado.' }, { status: 400 })
    }

    const title = subscriptionCheckoutTitle(tier, cycle)
    const firstAmount = tierChargeBrl(tier, cycle)
    const recurringAmount = tierChargeBrl(tier, cycle)
    const paymentMethodId = String(formData.payment_method_id || '').toLowerCase()
    const mode = String(formData.mode || '').toLowerCase()
    const externalRef = `subs:${tenantId}:${tier}:${cycle}:${randomUUID()}`

    let payment: any
    if (paymentMethodId === 'pix') {
      payment = await createMercadoPagoPixPayment({
        accessToken,
        orderId: externalRef,
        orderNumber: `SUBS-${tier}-${cycle.toUpperCase()}`,
        amount: firstAmount,
        customerName: session?.user?.name || 'Lojista',
        customerEmail: session?.user?.email || null,
        tenantName: title,
      })
    } else if (mode === 'recurring_card') {
      const immediateCardToken = String(formData.immediateCardToken || formData.cardToken || '').trim()
      const recurringCardToken = String(formData.recurringCardToken || '').trim()
      const payerEmail = String(formData.payerEmail || session?.user?.email || '').trim()
      const cardPaymentMethodId = String(formData.paymentMethodId || 'visa').trim()
      if (!immediateCardToken) {
        return NextResponse.json({ error: 'Token do cartão não informado.' }, { status: 400 })
      }
      if (!payerEmail) {
        return NextResponse.json({ error: 'E-mail do pagador não informado.' }, { status: 400 })
      }
      const recurring = CYCLE_RECURRING[cycle]
      const firstChargeResponse = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `subs-first:${tenantId}:${tier}:${cycle}:${randomUUID()}`,
        },
        body: JSON.stringify({
          transaction_amount: Number(firstAmount.toFixed(2)),
          token: immediateCardToken,
          description: `${title} — ${cycle === 'monthly' ? 'mensal' : 'período'}`,
          installments: 1,
          payment_method_id: cardPaymentMethodId || 'visa',
          external_reference: `subs-first:${tenantId}:${tier}:${cycle}:${randomUUID()}`,
          notification_url: `${URLS.APP}/api/payment/webhook`,
          payer: {
            email: payerEmail,
          },
        }),
        cache: 'no-store',
      })
      const firstCharge = await firstChargeResponse.json().catch(() => ({}))
      if (!firstChargeResponse.ok) {
        const errorText =
          typeof firstCharge?.message === 'string'
            ? firstCharge.message
            : `Falha ao cobrar primeira parcela (${firstChargeResponse.status})`
        return NextResponse.json({ error: errorText }, { status: 400 })
      }
      const firstStatus = String(firstCharge?.status || '').toLowerCase()
      payment = firstCharge
      if (firstStatus === 'approved') {
        const recurringTokenToUse = recurringCardToken || immediateCardToken
        const preapprovalResponse = await fetch('https://api.mercadopago.com/preapproval', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            reason: title,
            external_reference: `subs-rec:${tenantId}:${tier}:${cycle}:${randomUUID()}`,
            back_url: `${URLS.APP}/meu-plano?checkout=subscription&cycle=${cycle}&tier=${tier}`,
            payer_email: payerEmail,
            card_token_id: recurringTokenToUse,
            auto_recurring: {
              frequency: recurring.frequency,
              frequency_type: 'months',
              transaction_amount: Number(recurringAmount.toFixed(2)),
              currency_id: 'BRL',
              start_date: addMonthsIso(recurring.frequency),
            },
            status: 'authorized',
          }),
          cache: 'no-store',
        })
        const preapproval = await preapprovalResponse.json().catch(() => ({}))
        if (preapprovalResponse.ok && preapproval?.id) {
          payment = {
            ...firstCharge,
            preapprovalId: preapproval.id,
          }
          await prisma.auditLog.create({
            data: {
              action: AuditAction.UPDATE,
              entityType: 'SUBSCRIPTION_PREAPPROVAL_CREATED',
              entityId: String(preapproval.id),
              tenantId,
              changes: { cycle, tier, externalReference: `subs-rec:${tenantId}:${tier}:${cycle}` },
            },
          }).catch(() => { /* não crítico */ })
        } else {
          payment = {
            ...firstCharge,
            warning:
              typeof preapproval?.message === 'string'
                ? `Primeira parcela aprovada, mas falhou ao agendar recorrência: ${preapproval.message}`
                : 'Primeira parcela aprovada, mas falhou ao agendar recorrência.',
          }
        }
      }
    } else {
      payment = await createMercadoPagoPaymentFromBrickForm({
        accessToken,
        orderId: externalRef,
        orderNumber: `SUBS-${tier}-${cycle.toUpperCase()}`,
        amount: firstAmount,
        customerName: session?.user?.name || 'Lojista',
        customerEmail: session?.user?.email || null,
        tenantName: title,
        formData,
      })
    }

    const status = String(payment?.status || '').toLowerCase()
    const paymentIdStr = payment?.id ? String(payment.id) : undefined
    if (status === 'approved') {
      await activateTenantSubscriptionByCycle(tenantId, cycle, paymentIdStr, tier)
    }

    return NextResponse.json({
      ok: true,
      status,
      paymentId: payment?.id ? String(payment.id) : null,
      preapprovalId: payment?.preapprovalId ? String(payment.preapprovalId) : null,
      warning: typeof payment?.warning === 'string' ? payment.warning : null,
      nextAction: payment?.point_of_interaction?.transaction_data
        ? {
            qrCode: payment.point_of_interaction.transaction_data.qr_code || null,
            qrCodeBase64: payment.point_of_interaction.transaction_data.qr_code_base64 || null,
            ticketUrl: payment.point_of_interaction.transaction_data.ticket_url || null,
          }
        : null,
    })
  } catch (error) {
    console.error('[subscriptions/process-payment] erro:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao processar pagamento' },
      { status: 500 }
    )
  }
}
