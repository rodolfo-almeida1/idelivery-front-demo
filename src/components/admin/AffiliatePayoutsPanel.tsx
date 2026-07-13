import { prisma } from '@/lib/prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { groupAffiliatePayoutsByUser } from '@/lib/admin/group-financeiro-withdrawals'
import { GroupedAffiliatePayouts } from '@/components/admin/GroupedFinanceiroWithdrawals'

export async function AffiliatePayoutsPanel() {
  const payouts = await prisma.affiliatePayout.findMany({
    include: {
      user: { select: { name: true, email: true } },
    },
    orderBy: { requestedAt: 'desc' },
  })

  const pendingTotal = payouts.filter((p) => p.status === 'PENDING').reduce((s, p) => s + p.netAmount, 0)

  const groups = groupAffiliatePayoutsByUser(payouts).map((g) => ({
    userId: g.userId,
    name: g.name,
    email: g.email,
    rows: g.items.map((p) => ({
      id: p.id,
      requestedAt: p.requestedAt.toISOString(),
      amount: p.amount,
      fee: p.fee,
      netAmount: p.netAmount,
      pixKey: p.pixKey,
      pixKeyType: p.pixKeyType,
      status: p.status,
    })),
  }))

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Saques — Afiliados</h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
            Aprove ou rejeite pedidos de repasse da comissão provisionada (PIX informado pelo parceiro). Cada afiliado
            agrupa o histórico de saques; o mais recente aparece primeiro ao expandir.
          </p>
        </div>
        <div className="bg-amber-50 dark:bg-amber-900/20 px-4 py-2 rounded-xl border border-amber-100 dark:border-amber-800">
          <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase">Pendente (líquido)</p>
          <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{formatCurrency(pendingTotal)}</p>
        </div>
      </div>

      <GroupedAffiliatePayouts groups={groups} />
    </>
  )
}
