import { createHash } from 'crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { platformMonthlyPlanPriceBrl } from '@/lib/constants/platform-plan-mrr'

export type SubscriptionAccrualAction =
  | 'RENEW_30'
  | 'RENEW_90'
  | 'REACTIVATE'
  | 'SUSPEND'
  | 'RENEW_CUSTOM'
  | 'SET_EXPIRY'
  | 'CHANGE_PLAN'

function buildIdempotencyKey(
  tenantId: string,
  action: string,
  beforeEnd: Date | null,
  afterEnd: Date | null
): string {
  const raw = `${tenantId}|${action}|${beforeEnd?.toISOString() ?? 'none'}|${afterEnd?.toISOString() ?? 'none'}`
  return createHash('sha256').update(raw).digest('hex').slice(0, 40)
}

/**
 * Regista comissão do afiliado quando há renovação/reativação de assinatura da loja indicada.
 * Idempotente: mesma combinação (tenant, ação, datas antes/depois) não duplica.
 */
export async function recordAffiliateAccrualForSubscription(params: {
  tenantId: string
  action: SubscriptionAccrualAction
  beforeSubscriptionEnds: Date | null
  afterSubscriptionEnds: Date | null
}): Promise<{ created: boolean }> {
  const { tenantId, action, beforeSubscriptionEnds, afterSubscriptionEnds } = params

  if (action === 'SUSPEND' || action === 'CHANGE_PLAN') {
    return { created: false }
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      subscriptionPlan: true,
      referredByUserId: true,
    },
  })

  if (!tenant?.referredByUserId) {
    return { created: false }
  }

  const profile = await prisma.affiliateProfile.findUnique({
    where: { userId: tenant.referredByUserId },
    include: { user: { select: { isActive: true } } },
  })

  if (!profile?.isActive || !profile.user.isActive) {
    return { created: false }
  }

  const now = new Date()
  let billingMonths = 0
  if (action === 'RENEW_30') {
    billingMonths = 1
  } else if (action === 'RENEW_90') {
    billingMonths = 3
  } else if (action === 'REACTIVATE') {
    const hadValid = beforeSubscriptionEnds != null && beforeSubscriptionEnds > now
    if (!hadValid && afterSubscriptionEnds != null) {
      billingMonths = 1
    }
  } else if (action === 'RENEW_CUSTOM' || action === 'SET_EXPIRY') {
    const baselineMs = beforeSubscriptionEnds && beforeSubscriptionEnds > now
      ? beforeSubscriptionEnds.getTime()
      : now.getTime()
    const afterMs = afterSubscriptionEnds?.getTime() ?? 0
    const diffDays = Math.max(0, (afterMs - baselineMs) / (24 * 60 * 60 * 1000))
    billingMonths = Math.round((diffDays / 30) * 100) / 100
  }

  if (billingMonths <= 0) {
    return { created: false }
  }

  const monthly = platformMonthlyPlanPriceBrl(tenant.subscriptionPlan)
  const baseAmountBrl = monthly * billingMonths
  if (baseAmountBrl <= 0) {
    return { created: false }
  }

  const commissionPercent = profile.commissionPercent
  if (commissionPercent <= 0) {
    return { created: false }
  }

  const commissionAmountBrl = (baseAmountBrl * commissionPercent) / 100

  const source =
    action === 'RENEW_30'
      ? 'SUBSCRIPTION_RENEW_30'
      : action === 'RENEW_90'
        ? 'SUBSCRIPTION_RENEW_90'
        : action === 'RENEW_CUSTOM'
          ? 'SUBSCRIPTION_RENEW_CUSTOM'
          : action === 'SET_EXPIRY'
            ? 'SUBSCRIPTION_SET_EXPIRY'
            : 'SUBSCRIPTION_REACTIVATE'

  const idempotencyKey = buildIdempotencyKey(
    tenantId,
    source,
    beforeSubscriptionEnds,
    afterSubscriptionEnds
  )

  try {
    await prisma.affiliateAccrual.create({
      data: {
        affiliateProfileId: profile.id,
        affiliateUserId: profile.userId,
        tenantId: tenant.id,
        source,
        billingMonths,
        baseAmountBrl,
        commissionPercent,
        commissionAmountBrl,
        idempotencyKey,
      },
    })
    return { created: true }
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { created: false }
    }
    throw e
  }
}
