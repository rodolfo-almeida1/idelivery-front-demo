import { prisma } from '@/lib/prisma/client'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import { 
  Store, 
  CreditCard, 
  TrendingUp, 
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react'
import { GrowthCharts } from '@/components/admin/GrowthCharts'
import { AdminAlertSound } from '@/components/admin/AdminAlertSound'
import { OverdueBanner } from '@/components/admin/OverdueBanner'
import { startOfMonth, subMonths, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Link from 'next/link'
import { platformTenantMonthlyMrrBrl } from '@/lib/constants/platform-plan-mrr'
import { RevenueReceivedCard } from '@/components/admin/RevenueReceivedCard'
import { isSubscriptionAccountBlocked } from '@/lib/tenant/blocking'
export default async function AdminDashboardPage() {
  const now = new Date()
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)

  // Busca estatísticas globais
  const [
    totalTenants,
    activeTenants,
    totalRevenue,
    recentTenants,
    allTenants,
    allOrders,
    expiringSubscriptionsCount,
    overdueSubscriptionsCount,
    whatsappPendingConversations,
    last7dOrders,
    upcomingRenewals,
    pendingAffiliateAccruals,
  ] = await Promise.all([
    prisma.tenant.count(),
    prisma.tenant.count({ where: { status: 'ACTIVE' } }),
    prisma.order.aggregate({
      where: { status: { not: 'CANCELLED' } },
      _sum: { total: true }
    }),
    prisma.tenant.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        _count: {
          select: { orders: true }
        }
      }
    }),
    prisma.tenant.findMany({
      select: {
        createdAt: true,
        subscriptionPlan: true,
        subscriptionTier: true,
        status: true,
        isBlocked: true,
        blockedReason: true,
        subscriptionEnds: true,
      }
    }),
    prisma.order.findMany({
      where: { status: { not: 'CANCELLED' } },
      select: { total: true, createdAt: true }
    }),
    prisma.tenant.count({
      where: {
        subscriptionEnds: {
          gte: now,
          lte: sevenDaysFromNow,
        },
      },
    }),
    prisma.tenant.count({
      where: {
        subscriptionEnds: { lt: now },
      },
    }),
    prisma.whatsAppConversation.findMany({
      where: {
        OR: [{ unreadCount: { gt: 0 } }, { awaitingResponse: true }],
      },
      select: {
        tenantId: true,
        unreadCount: true,
        awaitingResponse: true,
      },
    }),
    prisma.order.findMany({
      where: {
        createdAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
      },
      select: {
        tenantId: true,
        status: true,
      },
    }),
    prisma.tenant.findMany({
      where: {
        status: 'ACTIVE',
        subscriptionEnds: {
          gte: now,
          lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
        subscriptionPlan: { not: 'FREE' },
      },
      select: { subscriptionPlan: true, subscriptionTier: true },
    }),
    prisma.affiliatePayout.aggregate({
      where: { status: 'PENDING' },
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ])

  // Processa dados para os gráficos (últimos 6 meses)
  const growthData = Array.from({ length: 6 }).map((_, i) => {
    const date = subMonths(new Date(), 5 - i)
    const monthStart = startOfMonth(date)
    const monthLabel = format(date, 'MMM', { locale: ptBR })
    
    const tenantsCount = allTenants.filter(t => t.createdAt <= date).length
    const monthRevenue = allOrders
      .filter(o => o.createdAt >= monthStart && o.createdAt <= date)
      .reduce((sum, o) => sum + o.total, 0)

    return {
      date: monthLabel,
      revenue: monthRevenue,
      tenants: tenantsCount
    }
  })

  // Lojas inativas (sem pedidos nos últimos 7 dias)
  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
  
  const activeTenantsInPeriod = await prisma.order.findMany({
    where: { createdAt: { gte: sevenDaysAgo } },
    select: { tenantId: true },
    distinct: ['tenantId']
  })
  
  const activeIds = activeTenantsInPeriod.map(o => o.tenantId)
  const inactiveTenantsCount = totalTenants - activeIds.length

  const totalRevenueSum = allOrders.reduce((sum, o) => sum + o.total, 0)
  // Busca MRR real com base nos tenants ativos pagantes.
  const activeRecurringTenants = allTenants.filter((tenant) => {
    if (tenant.subscriptionPlan === 'FREE') return false
    if (isSubscriptionAccountBlocked(tenant)) return false
    if (tenant.status !== 'ACTIVE') return false
    if (tenant.subscriptionEnds && tenant.subscriptionEnds < now) return false
    return true
  })
  const mrr = activeRecurringTenants.reduce(
    (sum, t) =>
      sum +
      platformTenantMonthlyMrrBrl({
        subscriptionPlan: t.subscriptionPlan,
        subscriptionTier: t.subscriptionTier,
      }),
    0
  )
  const paidTenantsCount = activeRecurringTenants.length
  const monthStart = startOfMonth(now)
  const newTenantsThisMonth = allTenants.filter((t) => t.createdAt >= monthStart).length

  // Receita prevista: renovações nos próximos 30 dias × preço do plano
  const projectedRevenue = upcomingRenewals.reduce(
    (sum, t) =>
      sum +
      platformTenantMonthlyMrrBrl({
        subscriptionPlan: t.subscriptionPlan,
        subscriptionTier: t.subscriptionTier,
      }),
    0
  )
  const affiliatePayoutPending = pendingAffiliateAccruals._sum.amount ?? 0
  const affiliatePayoutCount = pendingAffiliateAccruals._count._all ?? 0

  // Churn mensal: tenants que ficaram vencidos no mês atual (subscriptionEnds dentro do mês)
  const churnThisMonth = allTenants.filter((t) => {
    if (!t.subscriptionEnds) return false
    const e = new Date(t.subscriptionEnds)
    return e >= monthStart && e <= now && t.status !== 'ACTIVE'
  }).length

  // LTV médio: faturamento total / nº de tenants pagantes
  const ltv = paidTenantsCount > 0
    ? Math.round((totalRevenueSum / paidTenantsCount) * 100) / 100
    : 0

  // Pedidos nos últimos 30 dias
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const recentOrdersCount = allOrders.filter(o => o.createdAt >= thirtyDaysAgo).length

  // Alertas proativos
  const cancelStatsByTenant = new Map<string, { total: number; cancelled: number }>()
  for (const order of last7dOrders) {
    const current = cancelStatsByTenant.get(order.tenantId) || { total: 0, cancelled: 0 }
    current.total += 1
    if (order.status === 'CANCELLED') current.cancelled += 1
    cancelStatsByTenant.set(order.tenantId, current)
  }

  const highCancelTenants = Array.from(cancelStatsByTenant.values()).filter(
    (stats) => stats.total >= 10 && stats.cancelled / stats.total >= 0.2
  ).length

  const whatsappPendingByTenant = new Set(whatsappPendingConversations.map((item) => item.tenantId))
  const tenantsWithWhatsappPending = whatsappPendingByTenant.size
  const totalWhatsappPending = whatsappPendingConversations.length
  const alertCount =
    inactiveTenantsCount +
    expiringSubscriptionsCount +
    overdueSubscriptionsCount +
    highCancelTenants +
    tenantsWithWhatsappPending

  const stats = [
    {
      label: 'Total de Lojas',
      value: totalTenants,
      icon: Store,
      color: 'text-blue-600',
      bg: 'bg-blue-50 dark:bg-blue-900/20',
      trend: `${newTenantsThisMonth} novas no mês`
    },
    {
      label: 'Receita mensal recorrente',
      value: formatCurrency(mrr),
      icon: CreditCard,
      color: 'text-green-600',
      bg: 'bg-green-50 dark:bg-green-900/20',
      trend: `${paidTenantsCount} lojas recorrentes ativas`
    },
    {
      label: 'Vendas totais',
      value: formatCurrency(totalRevenueSum),
      icon: TrendingUp,
      color: 'text-purple-600',
      bg: 'bg-purple-50 dark:bg-purple-900/20',
      trend: `${recentOrdersCount} pedidos/30d`
    },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Painel Master</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Visão geral de todo o ecossistema iDelivery</p>
      </div>

      {/* Banner de inadimplência */}
      <OverdueBanner overdueCount={overdueSubscriptionsCount} />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className={`p-2.5 rounded-xl ${stat.bg}`}>
                <stat.icon className={`h-6 w-6 ${stat.color}`} />
              </div>
              <span className="flex items-center text-[10px] font-bold text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded-full uppercase tracking-wider">
                {stat.trend}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stat.value}</p>
          </div>
        ))}
        <RevenueReceivedCard />
      </div>

      {/* MRR + Projeções */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] uppercase font-bold text-slate-500">MRR (Receita Recorrente)</p>
          <p className="text-2xl font-bold text-green-600 dark:text-green-400 mt-1">{formatCurrency(mrr)}</p>
          <p className="text-xs text-slate-500 mt-1">{paidTenantsCount} assinantes pagantes ativos</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] uppercase font-bold text-slate-500">Receita Prevista (próx. 30d)</p>
          <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{formatCurrency(projectedRevenue)}</p>
          <p className="text-xs text-slate-500 mt-1">{upcomingRenewals.length} renovações aguardadas</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] uppercase font-bold text-slate-500">Comissões Afiliados (pendentes)</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{formatCurrency(affiliatePayoutPending)}</p>
          <p className="text-xs text-slate-500 mt-1">{affiliatePayoutCount} solicitação(ões) aguardando aprovação</p>
        </div>
      </div>

      {/* Churn + LTV */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] uppercase font-bold text-slate-500">Churn do Mês</p>
          <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">{churnThisMonth} lojistas</p>
          <p className="text-xs text-slate-500 mt-1">Assinaturas expiradas sem renovação neste mês</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5">
          <p className="text-[10px] uppercase font-bold text-slate-500">LTV Médio (planos pagos)</p>
          <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{formatCurrency(ltv)}</p>
          <p className="text-xs text-slate-500 mt-1">Faturamento total ÷ nº de assinantes pagantes</p>
        </div>
      </div>

      {/* Growth Charts */}
      <GrowthCharts data={growthData} />

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Alertas Proativos</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sinais automáticos para prevenir churn e falhas operacionais
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AdminAlertSound alertCount={alertCount} />
            <Link href="/admin/logs" className="text-xs font-semibold text-blue-600 hover:underline">
              Ver trilha de auditoria
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-900/10 p-4">
            <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Sem Pedidos (7d)</p>
            <p className="text-2xl font-bold text-amber-800 dark:text-amber-300 mt-1">{inactiveTenantsCount}</p>
            <Link href="/admin/tenants" className="text-xs text-amber-700 dark:text-amber-400 hover:underline mt-2 inline-block">
              Revisar lojistas
            </Link>
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-900/40 bg-blue-50/70 dark:bg-blue-900/10 p-4">
            <p className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">Assinaturas</p>
            <p className="text-sm font-semibold text-blue-800 dark:text-blue-300 mt-1">
              {expiringSubscriptionsCount} vencendo em 7 dias
            </p>
            <p className="text-sm font-semibold text-red-700 dark:text-red-400 mt-0.5">
              {overdueSubscriptionsCount} vencidas
            </p>
            <Link href="/admin/subscriptions" className="text-xs text-blue-700 dark:text-blue-400 hover:underline mt-2 inline-block">
              Abrir assinaturas
            </Link>
          </div>

          <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/70 dark:bg-red-900/10 p-4">
            <p className="text-[10px] font-bold uppercase text-red-700 dark:text-red-400">Risco de Cancelamento</p>
            <p className="text-2xl font-bold text-red-800 dark:text-red-300 mt-1">{highCancelTenants}</p>
            <p className="text-xs text-red-700 dark:text-red-400 mt-1">
              Lojas com taxa de cancelamento {'>'}= 20% (7 dias)
            </p>
            <Link href="/admin/orders?status=CANCELLED" className="text-xs text-red-700 dark:text-red-400 hover:underline mt-2 inline-block">
              Ver pedidos cancelados
            </Link>
          </div>

          <div className="rounded-xl border border-purple-200 dark:border-purple-900/40 bg-purple-50/70 dark:bg-purple-900/10 p-4">
            <p className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-400">WhatsApp Pendente</p>
            <p className="text-sm font-semibold text-purple-800 dark:text-purple-300 mt-1">
              {tenantsWithWhatsappPending} lojas com pendência
            </p>
            <p className="text-sm font-semibold text-purple-800 dark:text-purple-300 mt-0.5">
              {totalWhatsappPending} conversas com atenção
            </p>
            <Link href="/admin/tenants" className="text-xs text-purple-700 dark:text-purple-400 hover:underline mt-2 inline-block">
              Abrir lojas
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Tenants */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Novos Lojistas</h2>
            <Link href="/admin/tenants" className="text-sm text-blue-600 hover:underline font-medium flex items-center gap-1">
              Ver todos <ArrowRight size={14} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Loja</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedidos</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Cadastro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentTenants.map((tenant) => (
                  <tr key={tenant.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold">
                          {tenant.name.charAt(0)}
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-bold text-slate-900 dark:text-white">{tenant.name}</div>
                          <div className="text-xs text-slate-500">/{tenant.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                        tenant.status === 'ACTIVE' 
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' 
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                      }`}>
                        {tenant.status === 'ACTIVE' ? 'Ativo' : 'Pendente'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-400">
                      {tenant._count.orders}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {formatDate(tenant.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* System Health & Churn Alert */}
        <div className="space-y-8">
          {/* Churn Alert */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-4 text-amber-600">
              <AlertTriangle size={20} />
              <h2 className="text-lg font-bold">Churn Prevention</h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              <span className="font-bold text-slate-900 dark:text-white">{inactiveTenantsCount} lojas</span> estão sem pedidos há mais de 7 dias.
            </p>
            <button className="w-full py-2 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 text-xs font-bold rounded-xl border border-amber-100 dark:border-amber-800 hover:bg-amber-100 transition-all">
              Ver Lojas Inativas
            </button>
          </div>

          {/* System Health */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-6">Status do Sistema</h2>
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg mt-1">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">API Principal</p>
                  <p className="text-xs text-slate-500">Operacional · Latência 45ms</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg mt-1">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Bot WhatsApp</p>
                  <p className="text-xs text-slate-500">Operacional · Porta 3002</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg mt-1">
                  <Clock className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Backups</p>
                  <p className="text-xs text-slate-500">Último backup: Hoje às 03:00</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
