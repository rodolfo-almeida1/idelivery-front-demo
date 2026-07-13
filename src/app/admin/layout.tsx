import { requireRole } from '@/lib/auth/config'
import { AdminShell } from '@/components/admin/AdminShell'
import { prisma } from '@/lib/prisma/client'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole('SUPER_ADMIN')

  const [withdrawalsPending, feedbackPending, crmPending, affiliatesPending] = await Promise.all([
    prisma.withdrawal.count({ where: { status: 'PENDING' } }),
    prisma.tenantAppFeedback.count({ where: { status: 'OPEN' } }).catch(() => 0),
    (prisma as any).salesContact?.count({ where: { status: 'PENDING' } }).catch(() => 0) ?? 0,
    (prisma as any).affiliateApplication?.count({ where: { status: 'PENDING' } }).catch(() => 0) ?? 0,
  ])

  const pendingBadges = {
    withdrawals: withdrawalsPending,
    feedback: feedbackPending,
    crm: typeof crmPending === 'number' ? crmPending : 0,
    affiliates: typeof affiliatesPending === 'number' ? affiliatesPending : 0,
  }

  return <AdminShell pendingBadges={pendingBadges}>{children}</AdminShell>
}
