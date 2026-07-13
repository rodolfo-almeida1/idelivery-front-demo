import {
  AuditAction,
  SubscriptionBillingCycle,
  SubscriptionTier,
  TenantStatus,
} from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { recordAffiliateAccrualForSubscription, type SubscriptionAccrualAction } from '@/lib/affiliate/subscription-accrual'
import {
  processMatureTenantReferralRewards,
  qualifyTenantReferralRewardForPayment,
} from '@/lib/referrals/tenant-referral-rewards'

export type SubscriptionCycle = 'monthly' | 'quarterly' | 'annual'

const CYCLE_MONTHS: Record<SubscriptionCycle, number> = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
}

const CYCLE_TO_BILLING: Record<SubscriptionCycle, SubscriptionBillingCycle> = {
  monthly: 'MONTHLY',
  quarterly: 'QUARTERLY',
  annual: 'ANNUAL',
}

/** Legado: ciclo antigo mapeava para plano BASIC/PREMIUM/ENTERPRISE. */
const LEGACY_CYCLE_PLAN: Record<SubscriptionCycle, 'BASIC' | 'PREMIUM' | 'ENTERPRISE'> = {
  monthly: 'BASIC',
  quarterly: 'PREMIUM',
  annual: 'ENTERPRISE',
}

const CYCLE_ACTION: Record<SubscriptionCycle, SubscriptionAccrualAction> = {
  monthly: 'RENEW_30',
  quarterly: 'RENEW_90',
  annual: 'RENEW_CUSTOM',
}

const PLAN_RANK: Record<'FREE' | 'BASIC' | 'PREMIUM' | 'ENTERPRISE', number> = {
  FREE: 0,
  BASIC: 1,
  PREMIUM: 2,
  ENTERPRISE: 3,
}

export type ActivateSubscriptionInput = {
  tier?: SubscriptionTier | null
  cycle: SubscriptionCycle
  paymentId?: string
}

export async function activateTenantSubscription(
  tenantId: string,
  input: ActivateSubscriptionInput
): Promise<{ nextEnd: Date; nextPlan: string; nextTier: SubscriptionTier | null; skipped?: boolean }> {
  const { cycle, paymentId } = input

  if (paymentId) {
    const alreadyProcessed = await prisma.auditLog.findFirst({
      where: {
        entityType: 'SUBSCRIPTION_ACTIVATION',
        entityId: paymentId,
        tenantId,
      },
      select: { id: true },
    })
    if (alreadyProcessed) {
      console.log(`[activate-plan] Ignorado: paymentId=${paymentId} já processado para tenant=${tenantId}`)
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { subscriptionEnds: true, subscriptionPlan: true, subscriptionTier: true },
      })
      return {
        nextEnd: tenant?.subscriptionEnds ?? new Date(),
        nextPlan: tenant?.subscriptionPlan ?? 'BASIC',
        nextTier: tenant?.subscriptionTier ?? null,
        skipped: true,
      }
    }
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      subscriptionEnds: true,
      subscriptionPlan: true,
      subscriptionTier: true,
      subscriptionBillingCycle: true,
    },
  })
  if (!tenant) throw new Error('Tenant não encontrado para ativação de assinatura')

  const now = new Date()
  const baseDate =
    tenant.subscriptionEnds && tenant.subscriptionEnds > now
      ? new Date(tenant.subscriptionEnds)
      : now
  const nextEnd = new Date(baseDate)
  nextEnd.setMonth(nextEnd.getMonth() + CYCLE_MONTHS[cycle])

  const paidPlan = LEGACY_CYCLE_PLAN[cycle]
  const currentPlan = tenant.subscriptionPlan as 'FREE' | 'BASIC' | 'PREMIUM' | 'ENTERPRISE'
  const nextPlan = PLAN_RANK[paidPlan] >= PLAN_RANK[currentPlan] ? paidPlan : currentPlan

  const nextTier = input.tier ?? tenant.subscriptionTier ?? 'STARTER'
  const nextBillingCycle = CYCLE_TO_BILLING[cycle]

  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      status: TenantStatus.ACTIVE,
      subscriptionPlan: nextPlan,
      subscriptionEnds: nextEnd,
      subscriptionTier: nextTier,
      subscriptionBillingCycle: nextBillingCycle,
      isBlocked: false,
      blockedReason: null,
    },
  })

  await prisma.auditLog
    .create({
      data: {
        action: AuditAction.UPDATE,
        entityType: 'SUBSCRIPTION_ACTIVATION',
        entityId: paymentId ?? `manual-${tenantId}-${Date.now()}`,
        tenantId,
        changes: {
          cycle,
          tier: nextTier,
          billingCycle: nextBillingCycle,
          nextPlan,
          nextEnd: nextEnd.toISOString(),
          paymentId: paymentId ?? null,
        },
      },
    })
    .catch((e) => {
      console.warn('[activate-plan] Falha ao gravar audit log:', e)
    })

  try {
    await recordAffiliateAccrualForSubscription({
      tenantId,
      action: CYCLE_ACTION[cycle],
      beforeSubscriptionEnds: tenant.subscriptionEnds,
      afterSubscriptionEnds: nextEnd,
    })
  } catch (e) {
    console.warn('[activate-plan] Falha ao registrar accrual de afiliado:', e)
  }

  try {
    await qualifyTenantReferralRewardForPayment({
      referredTenantId: tenantId,
      paymentId,
    })
    await processMatureTenantReferralRewards(20)
  } catch (e) {
    console.warn('[activate-plan] Falha ao processar recompensa de indicação:', e)
  }

  return { nextEnd, nextPlan, nextTier }
}

/** Compatível com referências antigas sem tier explícito. */
export async function activateTenantSubscriptionByCycle(
  tenantId: string,
  cycle: SubscriptionCycle,
  paymentId?: string,
  tier?: SubscriptionTier | null
): Promise<{ nextEnd: Date; nextPlan: string; skipped?: boolean }> {
  const result = await activateTenantSubscription(tenantId, { cycle, paymentId, tier })
  return {
    nextEnd: result.nextEnd,
    nextPlan: result.nextPlan,
    skipped: result.skipped,
  }
}
