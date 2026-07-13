import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'
import { estimatedMrrForPlan } from '@/lib/constants/affiliate-mrr'
import { getAffiliateCommissionBalances, getAffiliatePayoutRules } from '@/lib/affiliate/balance'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || session.user.role !== 'AFFILIATE') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const profile = await prisma.affiliateProfile.findUnique({
    where: { userId: session.user.id },
    include: {
      user: { select: { name: true, email: true } },
    },
  })

  if (!profile) {
    return NextResponse.json({ error: 'Perfil de afiliado não encontrado' }, { status: 404 })
  }

  const [tenants, balances, rules, recentAccruals] = await Promise.all([
    prisma.tenant.findMany({
      where: { referredByUserId: session.user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        subscriptionPlan: true,
        status: true,
        createdAt: true,
      },
    }),
    getAffiliateCommissionBalances(session.user.id),
    getAffiliatePayoutRules(),
    prisma.affiliateAccrual.findMany({
      where: { affiliateUserId: session.user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        source: true,
        baseAmountBrl: true,
        commissionPercent: true,
        commissionAmountBrl: true,
        createdAt: true,
        tenant: { select: { name: true } },
      },
    }),
  ])

  let estimatedPlatformMrr = 0
  for (const t of tenants) {
    estimatedPlatformMrr += estimatedMrrForPlan(t.subscriptionPlan)
  }

  const estimatedMonthlyCommission =
    profile.isActive && estimatedPlatformMrr > 0
      ? (estimatedPlatformMrr * profile.commissionPercent) / 100
      : 0

  return NextResponse.json({
    profile: {
      code: profile.code,
      commissionPercent: profile.commissionPercent,
      isActive: profile.isActive,
    },
    user: profile.user,
    stats: {
      referralCount: tenants.length,
      estimatedPlatformMrr,
      estimatedMonthlyCommission,
    },
    balances,
    payoutRules: rules,
    recentAccruals,
    tenants,
  })
}
