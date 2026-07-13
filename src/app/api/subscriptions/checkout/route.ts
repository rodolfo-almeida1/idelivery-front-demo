import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { URLS } from '@/lib/constants/domains'
import {
  normalizePublicBillingCycle,
  normalizeSubscriptionTier,
  subscriptionCheckoutTitle,
  tierChargeBrl,
} from '@/lib/constants/subscription-pricing'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'
import type { SubscriptionTier } from '@prisma/client'

const CYCLE_RECURRING = {
  monthly: { frequency: 1 },
  quarterly: { frequency: 3 },
  annual: { frequency: 12 },
} as const

export async function POST(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const cycle = normalizePublicBillingCycle((body as { cycle?: unknown })?.cycle)
    const tierFromBody = normalizeSubscriptionTier((body as { tier?: unknown })?.tier)
    if (!cycle) {
      return NextResponse.json({ error: 'Ciclo inválido' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, email: true, slug: true, subscriptionTier: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    const tier: SubscriptionTier = tierFromBody ?? tenant.subscriptionTier ?? 'STARTER'

    const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
    const accessToken = resolveSubscriptionMasterAccessToken(stored)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Checkout indisponível no momento. Token de pagamento não configurado.' },
        { status: 400 }
      )
    }

    const title = subscriptionCheckoutTitle(tier, cycle)
    const amount = tierChargeBrl(tier, cycle)
    const externalRef = `subs-rec:${tenant.id}:${tier}:${cycle}:${randomUUID()}`
    const recurring = CYCLE_RECURRING[cycle]
    const response = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reason: title,
        external_reference: externalRef,
        payer_email: tenant.email || undefined,
        auto_recurring: {
          frequency: recurring.frequency,
          frequency_type: 'months',
          transaction_amount: Number(amount.toFixed(2)),
          currency_id: 'BRL',
          start_date: new Date(Date.now() + 60 * 1000).toISOString(),
        },
        back_url: `${URLS.APP}/meu-plano?checkout=subscription&cycle=${cycle}&tier=${tier}`,
        status: 'pending',
      }),
      cache: 'no-store',
    })

    if (!response.ok) {
      const raw = await response.text().catch(() => '')
      return NextResponse.json(
        { error: `Falha ao criar checkout (${response.status}). ${raw.slice(0, 200)}` },
        { status: 502 }
      )
    }

    const data = await response.json()
    const checkoutUrl = data?.init_point || data?.sandbox_init_point || null
    if (!checkoutUrl) {
      return NextResponse.json({ error: 'Checkout retornou sem URL de pagamento.' }, { status: 502 })
    }

    return NextResponse.json({ checkoutUrl })
  } catch (error) {
    console.error('[subscriptions/checkout] erro:', error)
    return NextResponse.json({ error: 'Erro interno ao iniciar checkout' }, { status: 500 })
  }
}
