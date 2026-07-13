import { prisma } from '@/lib/prisma/client'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import { 
  Clock, 
  Search,
  Settings,
  Download
} from 'lucide-react'
import Link from 'next/link'
import { TenantSubscriptionActions } from '@/components/admin/TenantSubscriptionActions'
import { SubscriptionsAutomationToolbar } from '@/components/admin/SubscriptionsAutomationToolbar'
import { TenantStatus, SubscriptionPlan } from '@prisma/client'
import { TIER_LABELS } from '@/lib/subscriptions/plan-capabilities'
import { getSubscriptionAutomationConfig } from '@/server/actions/admin'

const PLAN_LABELS: Record<SubscriptionPlan, string> = {
  FREE: 'Gratuito',
  BASIC: 'Básico',
  PREMIUM: 'Premium',
  ENTERPRISE: 'Empresarial',
}

const STATUS_LABELS: Record<TenantStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  BLOCKED: 'Bloqueado',
  SUSPENDED: 'Suspenso',
}

export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const query = typeof searchParams.q === 'string' ? searchParams.q.trim() : ''
  const plan = typeof searchParams.plan === 'string' ? (searchParams.plan as SubscriptionPlan) : undefined
  const status = typeof searchParams.status === 'string' ? (searchParams.status as TenantStatus) : undefined
  const exportHref = `/api/admin/export?kind=subscriptions${query ? `&q=${encodeURIComponent(query)}` : ''}${plan ? `&plan=${encodeURIComponent(plan)}` : ''}${status ? `&status=${encodeURIComponent(status)}` : ''}`

  const tenants = await prisma.tenant.findMany({
    where: {
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
              { slug: { contains: query, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(plan ? { subscriptionPlan: plan } : {}),
      ...(status ? { status } : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      subscriptionPlan: true,
      subscriptionTier: true,
      subscriptionBillingCycle: true,
      subscriptionEnds: true,
      status: true,
      _count: {
        select: { orders: true }
      }
    },
    orderBy: { subscriptionEnds: 'asc' }
  })
  const automationConfig = await getSubscriptionAutomationConfig()
  const autoEnabled = automationConfig.success ? Boolean(automationConfig.data?.enabled) : false

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Mensalidades e Planos</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Controle de faturamento e assinaturas dos lojistas</p>
        </div>
        <div className="flex items-center gap-3">
          <SubscriptionsAutomationToolbar initialAutoEnabled={autoEnabled} />
          <a
            href={exportHref}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-50 transition-all"
          >
            <Download size={18} />
            Exportar CSV
          </a>
          <Link 
            href="/admin/subscriptions/plans"
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-50 transition-all"
          >
            <Settings size={18} />
            Configurar Planos
          </Link>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <form className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="w-full lg:max-w-3xl grid grid-cols-1 md:grid-cols-3 gap-2">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                name="q"
                type="text" 
                defaultValue={query}
                placeholder="Filtrar por nome, e-mail ou slug..." 
                className="pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
            <select
              name="plan"
              defaultValue={plan || ''}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            >
              <option value="">Todos os planos</option>
              {Object.entries(PLAN_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <select
              name="status"
              defaultValue={status || ''}
              className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border-none rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            >
              <option value="">Todos os status</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/subscriptions"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Limpar
            </Link>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Filtrar
            </button>
          </div>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Lojista</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Plano</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Vencimento</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedidos</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                    Nenhum lojista encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : tenants.map((tenant) => {
                const now = new Date()
                const ends = tenant.subscriptionEnds ? new Date(tenant.subscriptionEnds) : null
                const isExpired = ends && ends < now
                const daysLeft = ends ? Math.ceil((ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null
                const isExpiringSoon = !isExpired && daysLeft != null && daysLeft <= 7
                return (
                  <tr key={tenant.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${isExpired ? 'bg-red-50/30 dark:bg-red-900/5' : ''}`}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{tenant.name}</div>
                      <div className="text-[11px] text-slate-500">/{tenant.slug}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {tenant.subscriptionTier
                            ? TIER_LABELS[tenant.subscriptionTier]
                            : 'Legado'}
                        </span>
                        <span className="text-[10px] text-slate-400">{PLAN_LABELS[tenant.subscriptionPlan]}</span>
                        {tenant.subscriptionPlan === 'FREE' && !isExpired && (
                          <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400 uppercase tracking-wider w-fit">
                            Teste
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className={`text-xs flex items-center gap-1.5 ${
                        isExpired ? 'text-red-500 font-bold' :
                        isExpiringSoon ? 'text-amber-500 font-semibold' :
                        'text-slate-600 dark:text-slate-400'
                      }`}>
                        <Clock className="h-3.5 w-3.5" />
                        {ends ? (
                          isExpired ? `Venceu ${formatDate(ends)}` :
                          isExpiringSoon ? `Vence em ${daysLeft}d (${formatDate(ends)})` :
                          formatDate(ends)
                        ) : 'Sem data'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        tenant.status === 'SUSPENDED' || tenant.status === 'BLOCKED'
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                          : isExpired
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                          : isExpiringSoon
                          ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                          : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                      }`}>
                        {tenant.status === 'SUSPENDED' || tenant.status === 'BLOCKED'
                          ? 'Suspenso'
                          : isExpired
                          ? 'Vencido'
                          : isExpiringSoon
                          ? 'Vence em breve'
                          : 'Em dia'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {tenant._count.orders}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <TenantSubscriptionActions
                        tenantId={tenant.id}
                        tenantName={tenant.name}
                        status={tenant.status}
                        currentPlan={tenant.subscriptionPlan}
                        currentTier={tenant.subscriptionTier}
                        currentBillingCycle={tenant.subscriptionBillingCycle}
                        currentExpiry={tenant.subscriptionEnds}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
