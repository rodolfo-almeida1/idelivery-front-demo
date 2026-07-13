import { NextRequest, NextResponse } from 'next/server'
import { TenantReferralRewardStatus } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { URLS } from '@/lib/constants/domains'
import {
  ensureTenantReferralProfileForUser,
  processMatureTenantReferralRewards,
} from '@/lib/referrals/tenant-referral-rewards'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

await processMatureTenantReferralRewards(30).catch((error) => {
      console.warn('[tenant/referrals] Falha ao processar recompensas maduras:', error)
    })

    const owner = await prisma.user.findFirst({
      where: { tenantId, role: 'TENANT_OWNER', isActive: true },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    })
    if (!owner) {
      return NextResponse.json({ error: 'Dono da loja não encontrado.' }, { status: 404 })
    }

    const { code } = await ensureTenantReferralProfileForUser(owner.id)
    const referralLink = `${URLS.BASE}/?ref=${encodeURIComponent(code)}`

    const [rewards, summary] = await Promise.all([
      prisma.tenantReferralReward.findMany({
        where: { referrerTenantId: tenantId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          referredTenant: {
            select: {
              name: true,
              slug: true,
              subscriptionPlan: true,
              status: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.tenantReferralReward.groupBy({
        by: ['status'],
        where: { referrerTenantId: tenantId },
        _count: { _all: true },
        _sum: { rewardDays: true },
      }),
    ])

    const counts = {
      pending: 0,
      approved: 0,
      cancelled: 0,
      reversed: 0,
      creditedDays: 0,
    }
    for (const row of summary) {
      if (row.status === TenantReferralRewardStatus.PENDING) counts.pending = row._count._all
      if (row.status === TenantReferralRewardStatus.APPROVED) {
        counts.approved = row._count._all
        counts.creditedDays = row._sum.rewardDays || 0
      }
      if (row.status === TenantReferralRewardStatus.CANCELLED) counts.cancelled = row._count._all
      if (row.status === TenantReferralRewardStatus.REVERSED) counts.reversed = row._count._all
    }

    return NextResponse.json({
      code,
      referralLink,
      rules: {
        rewardDays: 30,
        qualificationDelayDays: 7,
        maxAccumulatedDays: 365,
      },
      counts,
      rewards: rewards.map((reward) => ({
        id: reward.id,
        status: reward.status,
        rewardDays: reward.rewardDays,
        eligibleAt: reward.eligibleAt?.toISOString() ?? null,
        qualifiedAt: reward.qualifiedAt?.toISOString() ?? null,
        creditedAt: reward.creditedAt?.toISOString() ?? null,
        reversedAt: reward.reversedAt?.toISOString() ?? null,
        notes: reward.notes,
        referredTenant: {
          name: reward.referredTenant.name,
          slug: reward.referredTenant.slug,
          subscriptionPlan: reward.referredTenant.subscriptionPlan,
          status: reward.referredTenant.status,
          createdAt: reward.referredTenant.createdAt.toISOString(),
        },
      })),
    })
  } catch (error) {
    console.error('[GET /api/tenant/referrals]', error)
    return NextResponse.json({ error: 'Não foi possível carregar indicações.' }, { status: 500 })
  }
}
