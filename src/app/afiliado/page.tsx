import { prisma } from '@/lib/prisma/client'
import { requireAuth } from '@/lib/auth/config'
import { redirect } from 'next/navigation'
import { estimatedMrrForPlan } from '@/lib/constants/affiliate-mrr'
import { formatCurrency } from '@/lib/utils/format'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { getAffiliateCommissionBalances, getAffiliatePayoutRules } from '@/lib/affiliate/balance'
import { AffiliatePayoutRequestForm } from '@/components/affiliate/AffiliatePayoutRequestForm'

const SOURCE_LABELS: Record<string, string> = {
  SUBSCRIPTION_RENEW_30: 'Renovação +30 dias',
  SUBSCRIPTION_RENEW_90: 'Renovação +90 dias',
  SUBSCRIPTION_REACTIVATE: 'Reativação de assinatura',
}

export default async function AfiliadoDashboardPage() {
  const session = await requireAuth()
  if (session.user.role !== 'AFFILIATE') {
    redirect('/login')
  }

  const userId = session.user.id
  if (!userId) {
    redirect('/login')
  }

  const profile = await prisma.affiliateProfile.findUnique({
    where: { userId },
    include: { user: { select: { name: true, email: true } } },
  })

  if (!profile) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-6">
        <p className="font-semibold text-amber-900 dark:text-amber-100">
          Sua conta ainda não tem perfil de afiliado. Entre em contato com o suporte.
        </p>
      </div>
    )
  }

  const [tenants, balances, rules, accruals, payouts, pendingCount] = await Promise.all([
    prisma.tenant.findMany({
      where: { referredByUserId: userId },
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
    getAffiliateCommissionBalances(userId),
    getAffiliatePayoutRules(),
    prisma.affiliateAccrual.findMany({
      where: { affiliateUserId: userId },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: { tenant: { select: { name: true } } },
    }),
    prisma.affiliatePayout.findMany({
      where: { affiliateUserId: userId },
      orderBy: { requestedAt: 'desc' },
      take: 20,
    }),
    prisma.affiliatePayout.count({
      where: { affiliateUserId: userId, status: 'PENDING' },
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

  const baseUrl = process.env.NEXT_PUBLIC_BASE_DOMAIN || 'idelivery.app'
  const refLink = `https://${baseUrl}/?ref=${encodeURIComponent(profile.code)}`

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Olá, {profile.user.name}</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-1">
          Indicações, comissão provisionada em renovações de assinatura (via admin) e pedidos de saque.
        </p>
      </div>

      {!profile.isActive && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 text-sm font-medium text-amber-900 dark:text-amber-100">
          Seu programa de afiliado está pausado. Novas indicações não serão atribuídas até a reativação pelo
          administrador.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Indicações</p>
          <p className="text-3xl font-black mt-2">{tenants.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">MRR ref. (lojas)</p>
          <p className="text-2xl font-black mt-2">{formatCurrency(estimatedPlatformMrr)}</p>
          <p className="text-xs text-slate-500 mt-1">Estimativa mensal por plano</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Comissão ref. / mês</p>
          <p className="text-2xl font-black mt-2 text-emerald-600 dark:text-emerald-400">
            {formatCurrency(estimatedMonthlyCommission)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{profile.commissionPercent}% do MRR de referência</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Provisionado (real)</p>
          <p className="text-2xl font-black mt-2">{formatCurrency(balances.totalAccrued)}</p>
          <p className="text-xs text-slate-500 mt-1">Renovações +30/+90 e reativações</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Já pago (líquido)</p>
          <p className="text-2xl font-black mt-2">{formatCurrency(balances.totalPaidOutNet)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Disponível p/ saque</p>
          <p className="text-2xl font-black mt-2 text-blue-600 dark:text-blue-400">
            {formatCurrency(balances.available)}
          </p>
          {balances.pendingReservedGross > 0 && (
            <p className="text-xs text-amber-600 mt-1">Reservado (pedido pendente): {formatCurrency(balances.pendingReservedGross)}</p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3">
        <h2 className="font-bold text-lg">Seu link de indicação</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Compartilhe este link. Quando alguém abrir o site e se cadastrar, a loja fica vinculada a você.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <code className="flex-1 text-sm break-all rounded-xl bg-slate-100 dark:bg-slate-800 px-4 py-3 font-mono">
            {refLink}
          </code>
        </div>
        <p className="text-xs text-slate-500">
          Código: <strong>{profile.code}</strong> (parâmetro <strong>?ref=</strong> na landing)
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
        <div>
          <h2 className="font-bold text-lg">Solicitar saque</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Valor mínimo: <strong>{formatCurrency(rules.minPayoutBrl)}</strong>. Taxa fixa por pedido:{' '}
            <strong>{formatCurrency(rules.feeBrl)}</strong> (definidos pelo administrador nas configurações globais).
          </p>
        </div>
        <AffiliatePayoutRequestForm
          available={balances.available}
          minPayoutBrl={rules.minPayoutBrl}
          feeBrl={rules.feeBrl}
          hasPendingPayout={pendingCount > 0}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-lg">Histórico de saques</h2>
        </div>
        {payouts.length === 0 ? (
          <p className="p-6 text-slate-500 text-sm">Nenhum pedido ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                  <th className="px-6 py-3 font-semibold">Data</th>
                  <th className="px-6 py-3 font-semibold">Bruto / líquido</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 font-semibold">PIX</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-6 py-3 text-slate-500">{format(p.requestedAt, "d MMM yyyy HH:mm", { locale: ptBR })}</td>
                    <td className="px-6 py-3">
                      {formatCurrency(p.amount)} → <strong>{formatCurrency(p.netAmount)}</strong>
                    </td>
                    <td className="px-6 py-3">{p.status}</td>
                    <td className="px-6 py-3 text-xs truncate max-w-[180px]">{p.pixKey || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-lg">Comissões provisionadas (ledger)</h2>
          <p className="text-xs text-slate-500 mt-1">Gerado automaticamente quando o admin renova ou reativa a assinatura da loja indicada.</p>
        </div>
        {accruals.length === 0 ? (
          <p className="p-6 text-slate-500 text-sm">Ainda não há eventos de assinatura registados para as suas indicações.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                  <th className="px-6 py-3 font-semibold">Data</th>
                  <th className="px-6 py-3 font-semibold">Loja</th>
                  <th className="px-6 py-3 font-semibold">Evento</th>
                  <th className="px-6 py-3 font-semibold">Base</th>
                  <th className="px-6 py-3 font-semibold">%</th>
                  <th className="px-6 py-3 font-semibold">Comissão</th>
                </tr>
              </thead>
              <tbody>
                {accruals.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-6 py-3 text-slate-500">{format(a.createdAt, "d MMM yyyy HH:mm", { locale: ptBR })}</td>
                    <td className="px-6 py-3 font-medium">{a.tenant.name}</td>
                    <td className="px-6 py-3">{SOURCE_LABELS[a.source] ?? a.source}</td>
                    <td className="px-6 py-3">{formatCurrency(a.baseAmountBrl)}</td>
                    <td className="px-6 py-3">{a.commissionPercent}%</td>
                    <td className="px-6 py-3 font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(a.commissionAmountBrl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-bold text-lg">Lojas indicadas</h2>
        </div>
        {tenants.length === 0 ? (
          <p className="p-6 text-slate-500 text-sm">Nenhuma loja ainda. Envie seu link para começar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 text-left text-xs uppercase text-slate-500">
                  <th className="px-6 py-3 font-semibold">Loja</th>
                  <th className="px-6 py-3 font-semibold">Plano</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 font-semibold">Cadastro</th>
                </tr>
              </thead>
              <tbody>
                {tenants.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-6 py-3 font-medium">{t.name}</td>
                    <td className="px-6 py-3">{t.subscriptionPlan}</td>
                    <td className="px-6 py-3">{t.status}</td>
                    <td className="px-6 py-3 text-slate-500">{format(t.createdAt, "d MMM yyyy", { locale: ptBR })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
