import { prisma } from '@/lib/prisma/client'
import { formatCurrency, formatDate } from '@/lib/utils/format'
import { 
  Calendar,
  Globe,
  TrendingUp,
  AlertTriangle,
  Clock,
  Download
} from 'lucide-react'
import Link from 'next/link'
import { TenantStatusToggle } from '@/components/admin/TenantStatusToggle'
import { ImpersonateButton } from '@/components/admin/ImpersonateButton'
import { TenantFilters } from '@/components/admin/TenantFilters'
import { TenantActions } from '@/components/admin/TenantActions'
import { TenantStatus, SubscriptionPlan } from '@prisma/client'
import { TenantBulkActionsBar } from '@/components/admin/TenantBulkActionsBar'
import { ProvisionOrganicTenantModal } from '@/components/admin/ProvisionOrganicTenantModal'

export default async function AdminTenantsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const search = typeof searchParams.search === 'string' ? searchParams.search : undefined
  const status = typeof searchParams.status === 'string' ? searchParams.status as TenantStatus : undefined
  const plan = typeof searchParams.plan === 'string' ? searchParams.plan as SubscriptionPlan : undefined
  const dateFrom = typeof searchParams.dateFrom === 'string' ? new Date(searchParams.dateFrom) : undefined
  const dateTo = typeof searchParams.dateTo === 'string' ? new Date(searchParams.dateTo) : undefined

  const tenants = await prisma.tenant.findMany({
    where: {
      AND: [
        search ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ]
        } : {},
        status ? { status } : {},
        plan ? { subscriptionPlan: plan } : {},
        dateFrom ? { createdAt: { gte: dateFrom } } : {},
        dateTo ? { createdAt: { lte: dateTo } } : {},
      ]
    },
    orderBy: { createdAt: 'desc' },
    include: {
      _count: {
        select: { 
          orders: true,
          products: true,
          users: true
        }
      },
      orders: {
        where: { status: { not: 'CANCELLED' } },
        select: { total: true }
      }
    }
  })

  const tenantsWithRevenue = tenants.map(tenant => {
    const totalRevenue = tenant.orders.reduce((sum, order) => sum + order.total, 0)
    return {
      ...tenant,
      totalRevenue
    }
  })
  const exportHref = `/api/admin/export?kind=tenants${search ? `&search=${encodeURIComponent(search)}` : ''}${status ? `&status=${encodeURIComponent(status)}` : ''}${plan ? `&plan=${encodeURIComponent(plan)}` : ''}${searchParams.dateFrom ? `&dateFrom=${encodeURIComponent(String(searchParams.dateFrom))}` : ''}${searchParams.dateTo ? `&dateTo=${encodeURIComponent(String(searchParams.dateTo))}` : ''}`

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Gerenciar Lojistas</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Controle total sobre as lojas cadastradas na plataforma</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ProvisionOrganicTenantModal />
          <a
            href={exportHref}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </a>
        </div>
      </div>

      <TenantFilters />

      <TenantBulkActionsBar
        search={search}
        status={status}
        plan={plan}
        currentResultCount={tenantsWithRevenue.length}
      />

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Lojista</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Plano / Status</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Faturamento Total</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Carteira</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Métricas</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Cadastro</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {tenantsWithRevenue.map((tenant) => (
                <tr key={tenant.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Link href={`/admin/tenants/${tenant.id}`} className="flex items-center">
                      <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 font-bold border border-slate-200 dark:border-slate-700 group-hover:border-blue-500 transition-colors overflow-hidden">
                        {tenant.logo ? (
                          <img src={tenant.logo} alt={tenant.name} className="h-full w-full object-cover" />
                        ) : (
                          tenant.name.charAt(0)
                        )}
                      </div>
                      <div className="ml-4">
                        <div className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">{tenant.name}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          menu.idelivery.app/{tenant.slug}
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {(() => {
                      const now = new Date()
                      const ends = tenant.subscriptionEnds ? new Date(tenant.subscriptionEnds) : null
                      const isExpired = ends && ends < now
                      const daysLeft = ends ? Math.ceil((ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null
                      const isExpiringSoon = !isExpired && daysLeft != null && daysLeft <= 7

                      return (
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 uppercase tracking-wider">
                            {tenant.subscriptionPlan}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <div className={`h-2 w-2 rounded-full ${
                              tenant.status === 'ACTIVE' && !isExpired ? 'bg-green-500' :
                              isExpired ? 'bg-red-500' :
                              'bg-amber-500'
                            }`} />
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                              {tenant.status === 'SUSPENDED' || tenant.status === 'BLOCKED' ? 'Suspenso' :
                               isExpired ? 'Vencido' :
                               tenant.status === 'ACTIVE' ? 'Ativo' : 'Pendente'}
                            </span>
                          </div>
                          {ends && (
                            <div className={`flex items-center gap-1 text-[10px] font-medium ${
                              isExpired ? 'text-red-500' : isExpiringSoon ? 'text-amber-500' : 'text-slate-400'
                            }`}>
                              {isExpired ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              {isExpired
                                ? `Venceu ${formatDate(ends)}`
                                : isExpiringSoon
                                ? `Vence em ${daysLeft}d`
                                : formatDate(ends)}
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-green-600 dark:text-green-400">
                        {formatCurrency(tenant.totalRevenue)}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase font-medium flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" /> Bruto acumulado
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-blue-600 dark:text-blue-400">
                        {formatCurrency(tenant.balance || 0)}
                      </span>
                      <span className="text-[10px] text-slate-400 uppercase font-medium">
                        Saldo da carteira
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex gap-4 text-xs">
                      <div className="text-center">
                        <p className="text-slate-400 font-medium uppercase">Pedidos</p>
                        <p className="text-slate-900 dark:text-white font-bold">{tenant._count.orders}</p>
                      </div>
                      <div className="text-center border-l border-slate-200 dark:border-slate-800 pl-4">
                        <p className="text-slate-400 font-medium uppercase">Produtos</p>
                        <p className="text-slate-900 dark:text-white font-bold">{tenant._count.products}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatDate(tenant.createdAt)}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2">
                      <TenantActions 
                        tenantId={tenant.id} 
                        tenantName={tenant.name} 
                        tenantSlug={tenant.slug}
                        currentStatus={tenant.status} 
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
