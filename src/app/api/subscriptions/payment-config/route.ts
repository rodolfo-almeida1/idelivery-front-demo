import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolveSubscriptionMasterPublicKey,
} from '@/lib/payments/platform-integrations-storage'
import {
  normalizePublicBillingCycle,
  normalizeSubscriptionTier,
  subscriptionCheckoutTitle,
  tierChargeBrl,
  type PublicBillingCycle,
} from '@/lib/constants/subscription-pricing'
import type { SubscriptionTier } from '@prisma/client'

const CYCLE_RECURRING: Record<PublicBillingCycle, { frequency: number }> = {
  monthly: { frequency: 1 },
  quarterly: { frequency: 3 },
  annual: { frequency: 12 },
}

export async function GET(request: NextRequest) {
  const { tenantId } = await getSessionWithTenant(request)
  if (!tenantId) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const params = new URL(request.url).searchParams
  const cycle = normalizePublicBillingCycle(params.get('cycle'))
  if (!cycle) return NextResponse.json({ error: 'Ciclo inválido' }, { status: 400 })

  const tierFromQuery = normalizeSubscriptionTier(params.get('tier'))
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { subscriptionTier: true },
  })
  const tier: SubscriptionTier = tierFromQuery ?? tenant?.subscriptionTier ?? 'STARTER'

  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  const publicKey = resolveSubscriptionMasterPublicKey(stored)
  if (!publicKey) {
    return NextResponse.json({ error: 'Chave pública do checkout não configurada.' }, { status: 400 })
  }

  const recurring = CYCLE_RECURRING[cycle]
  const charge = tierChargeBrl(tier, cycle)
  const recurringAmount = cycle === 'monthly' ? charge : charge

  return NextResponse.json({
    cycle,
    tier,
    title: subscriptionCheckoutTitle(tier, cycle),
    amount: charge,
    recurringAmount,
    frequencyMonths: recurring.frequency,
    publicKey,
  })
}
