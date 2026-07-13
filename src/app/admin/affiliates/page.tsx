import { prisma } from '@/lib/prisma/client'
import { commercialAffiliateListWhere } from '@/lib/affiliate/commercial-profile'
import { AffiliateCreateForm } from '@/components/admin/AffiliateCreateForm'
import { AffiliateActiveToggle } from '@/components/admin/AffiliateActiveToggle'
import { AffiliateCommissionEditor } from '@/components/admin/AffiliateCommissionEditor'
import { AffiliateApplicationStatusActions } from '@/components/admin/AffiliateApplicationStatusActions'
import { AffiliateDetailsModal } from '@/components/admin/AffiliateDetailsModal'
import { formatCurrency, formatDate } from '@/lib/utils/format'

export default async function AdminAffiliatesPage() {
  const profiles = await prisma.affiliateProfile.findMany({
    where: commercialAffiliateListWhere,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, email: true, name: true, phone: true, isActive: true, role: true } },
    },
  })
  const applications = await (prisma as any).affiliateApplication.findMany({
    orderBy: { createdAt: 'desc' },
    take: 120,
  })

  const normalizeDigits = (value: string | null | undefined) => (value || '').replace(/\D/g, '')
  const applicationsByWhatsapp = new Map<string, typeof applications>()
  for (const app of applications as Array<{ whatsapp: string }>) {
    const key = normalizeDigits(app.whatsapp)
    if (!key) continue
    const current = applicationsByWhatsapp.get(key) || []
    current.push(app as any)
    applicationsByWhatsapp.set(key, current)
  }

  const rows = await Promise.all(
    profiles.map(async (p) => {
      const [referralCount, accruedAgg, paidAgg, pendingPayouts, pendingPayoutAmountAgg, activeTenants, recentReferrals, recentAccruals, recentPayouts] = await Promise.all([
        prisma.tenant.count({ where: { referredByUserId: p.userId } }),
        prisma.affiliateAccrual.aggregate({
          where: { affiliateUserId: p.userId },
          _sum: { commissionAmountBrl: true },
          _count: { _all: true },
        }),
        prisma.affiliatePayout.aggregate({
          where: { affiliateUserId: p.userId, status: 'COMPLETED' },
          _sum: { amount: true },
        }),
        prisma.affiliatePayout.count({ where: { affiliateUserId: p.userId, status: 'PENDING' } }),
        prisma.affiliatePayout.aggregate({
          where: { affiliateUserId: p.userId, status: 'PENDING' },
          _sum: { netAmount: true },
        }),
        prisma.tenant.count({
          where: { referredByUserId: p.userId, status: 'ACTIVE' },
        }),
        prisma.tenant.findMany({
          where: { referredByUserId: p.userId },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            subscriptionPlan: true,
            createdAt: true,
          },
        }),
        prisma.affiliateAccrual.findMany({
          where: { affiliateUserId: p.userId },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            id: true,
            source: true,
            commissionAmountBrl: true,
            createdAt: true,
          },
        }),
        prisma.affiliatePayout.findMany({
          where: { affiliateUserId: p.userId },
          orderBy: { requestedAt: 'desc' },
          take: 8,
          select: {
            id: true,
            status: true,
            amount: true,
            netAmount: true,
            requestedAt: true,
          },
        }),
      ])
      const linkedApplications = applicationsByWhatsapp.get(normalizeDigits(p.user.phone)) || []
      return {
        ...p,
        referralCount,
        accruedTotal: accruedAgg._sum.commissionAmountBrl ?? 0,
        accrualCount: accruedAgg._count._all ?? 0,
        paidTotal: paidAgg._sum?.amount ?? 0,
        pendingPayouts,
        pendingPayoutAmount: pendingPayoutAmountAgg._sum.netAmount ?? 0,
        activeTenants,
        recentReferrals,
        recentAccruals,
        recentPayouts,
        linkedApplications,
      }
    })
  )

  const totalAccrued = rows.reduce((sum, r) => sum + r.accruedTotal, 0)
  const totalPaid = rows.reduce((sum, r) => sum + r.paidTotal, 0)
  const totalPending = rows.reduce((sum, r) => sum + r.pendingPayouts, 0)

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Afiliados</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Parceiros comerciais que indicam lojas pelo link <code className="text-xs">?ref=CÓDIGO</code>.
            Lojistas só no <strong className="font-semibold">Indique e Ganhe</strong> (sem indicações) não aparecem aqui.
          </p>
        </div>
        <AffiliateCreateForm />
      </div>

      {/* Resumo geral */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Total Provisionado</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{formatCurrency(totalAccrued)}</p>
          <p className="text-xs text-slate-500 mt-0.5">{rows.length} afiliados</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Total Pago</p>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-1">{formatCurrency(totalPaid)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] font-bold uppercase text-slate-500">Saques Pendentes</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{totalPending}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-3 font-semibold">Parceiro</th>
                <th className="px-4 py-3 font-semibold">Código</th>
                <th className="px-4 py-3 font-semibold">% comissão</th>
                <th className="px-4 py-3 font-semibold">Provisionado</th>
                <th className="px-4 py-3 font-semibold">Pago</th>
                <th className="px-4 py-3 font-semibold">Indicações</th>
                <th className="px-4 py-3 font-semibold">Ativos</th>
                <th className="px-4 py-3 font-semibold">Criado</th>
                <th className="px-4 py-3 font-semibold">Ativo</th>
                <th className="px-4 py-3 font-semibold">Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{p.user.name}</div>
                    <div className="text-xs text-slate-500">{p.user.email}</div>
                    {p.user.role !== 'AFFILIATE' ? (
                      <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                        Conta lojista (parceiro ativo)
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                  <td className="px-4 py-3">
                    <AffiliateCommissionEditor profileId={p.id} initialPercent={p.commissionPercent} compact />
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-700 dark:text-slate-300 font-semibold">{formatCurrency(p.accruedTotal)}</div>
                    <div className="text-[10px] text-slate-400">{p.accrualCount} eventos</div>
                  </td>
                  <td className="px-4 py-3 text-green-600 dark:text-green-400 font-semibold">{formatCurrency(p.paidTotal)}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{p.referralCount}</div>
                    {p.pendingPayouts > 0 && (
                      <div className="text-[10px] text-amber-500">{p.pendingPayouts} saque(s) pend.</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${p.activeTenants > 0 ? 'text-green-600 dark:text-green-400' : 'text-slate-400'}`}>
                      {p.activeTenants}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(p.createdAt)}</td>
                  <td className="px-4 py-3">
                    <AffiliateActiveToggle profileId={p.id} initialActive={p.isActive} />
                  </td>
                  <td className="px-4 py-3">
                    <AffiliateDetailsModal
                      profileId={p.id}
                      userRole={p.user.role}
                      referralCount={p.referralCount}
                      affiliate={{
                        name: p.user.name,
                        email: p.user.email,
                        phone: p.user.phone || null,
                        code: p.code,
                        commissionPercent: p.commissionPercent,
                        isActive: p.isActive,
                        createdAt: p.createdAt,
                        notes: p.notes,
                        referralCount: p.referralCount,
                        activeTenants: p.activeTenants,
                        accruedTotal: p.accruedTotal,
                        paidTotal: p.paidTotal,
                        pendingPayouts: p.pendingPayouts,
                        pendingPayoutAmount: p.pendingPayoutAmount,
                        recentReferrals: p.recentReferrals,
                        recentAccruals: p.recentAccruals,
                        recentPayouts: p.recentPayouts,
                        linkedApplications: p.linkedApplications,
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <p className="p-8 text-center text-slate-500 text-sm">Nenhum afiliado cadastrado.</p>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-slate-900 dark:text-white">Solicitações públicas de afiliado</h2>
          <p className="text-xs text-slate-500 mt-1">
            Cadastros enviados em <code>/afiliados</code> para triagem da equipa.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="px-4 py-3 font-semibold">Nome</th>
                <th className="px-4 py-3 font-semibold">Instagram</th>
                <th className="px-4 py-3 font-semibold">WhatsApp</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Data</th>
                <th className="px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((item: {
                id: string
                fullName: string
                instagramHandle: string
                whatsapp: string
                notes: string | null
                status: 'PENDING' | 'APPROVED' | 'REJECTED'
                createdAt: Date
              }) => (
                <tr key={item.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{item.fullName}</div>
                    {item.notes ? <div className="text-xs text-slate-500 mt-1">{item.notes}</div> : null}
                  </td>
                  <td className="px-4 py-3">@{item.instagramHandle}</td>
                  <td className="px-4 py-3">{item.whatsapp}</td>
                  <td className="px-4 py-3">{item.status}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(item.createdAt)}</td>
                  <td className="px-4 py-3">
                    <AffiliateApplicationStatusActions applicationId={item.id} currentStatus={item.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {applications.length === 0 ? (
          <p className="p-8 text-center text-slate-500 text-sm">Nenhuma solicitação recebida ainda.</p>
        ) : null}
      </div>
    </div>
  )
}
