import { prisma } from '@/lib/prisma/client'

export type AffiliateCommissionBalances = {
  totalAccrued: number
  totalPaidOutNet: number
  pendingReservedGross: number
  available: number
}

export async function getAffiliateCommissionBalances(affiliateUserId: string): Promise<AffiliateCommissionBalances> {
  const [accrued, paid, pending] = await Promise.all([
    prisma.affiliateAccrual.aggregate({
      where: { affiliateUserId },
      _sum: { commissionAmountBrl: true },
    }),
    prisma.affiliatePayout.aggregate({
      where: { affiliateUserId, status: 'COMPLETED' },
      _sum: { netAmount: true },
    }),
    prisma.affiliatePayout.aggregate({
      where: { affiliateUserId, status: 'PENDING' },
      _sum: { amount: true },
    }),
  ])

  const totalAccrued = accrued._sum.commissionAmountBrl ?? 0
  const totalPaidOutNet = paid._sum.netAmount ?? 0
  const pendingReservedGross = pending._sum.amount ?? 0
  const available = Math.max(0, totalAccrued - totalPaidOutNet - pendingReservedGross)

  return {
    totalAccrued,
    totalPaidOutNet,
    pendingReservedGross,
    available,
  }
}

export async function getAffiliatePayoutRules(): Promise<{ minPayoutBrl: number; feeBrl: number }> {
  const gs = await prisma.globalSettings.findUnique({
    where: { key: 'global' },
    select: { affiliateMinPayoutBrl: true, affiliatePayoutFeeBrl: true },
  })
  return {
    minPayoutBrl: gs?.affiliateMinPayoutBrl ?? 50,
    feeBrl: gs?.affiliatePayoutFeeBrl ?? 0,
  }
}
