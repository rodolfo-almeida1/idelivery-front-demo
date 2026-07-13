import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils/format'
import { OrderStatus } from '@prisma/client'
import { DashboardChartsLazy } from '@/components/tenant/DashboardChartsLazy'
import { PendingOrdersAlert } from '@/components/tenant/PendingOrdersAlert'
import { QuickActions } from '@/components/tenant/QuickActions'
import { PrintOrderButton } from '@/components/tenant/PrintOrderButton'
import { SalesInsights } from '@/components/ai/SalesInsights'
import { analyticsRangeUtcFromDays, brazilCalendarStartUtc } from '@/lib/utils/brazil-time'
import Link from 'next/link'
import Image from 'next/image'
import { Wallet, Trophy } from 'lucide-react'
import { getTopProductsByTenant } from '@/server/queries/product-stats'
import { PeakHoursWidget } from '@/components/tenant/PeakHoursWidget'
import { NewOrdersBlock } from '@/components/tenant/NewOrdersBlock'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { OperationalDashboard } from '@/components/tenant/OperationalDashboard'
import { getOperationalDashboardData } from '@/lib/cash-register/operational-stats'

export default async function TenantDashboard() {
  const tenantId = await getEffectiveTenantIdForLayout()
  
  if (!tenantId) {
    redirect('/login')
  }

  const operationalData = await getOperationalDashboardData(prisma, tenantId)

  const todayStart = brazilCalendarStartUtc(0)
  const yesterdayStart = brazilCalendarStartUtc(1)
  const weekStart = brazilCalendarStartUtc(7)
  const lastWeekStart = brazilCalendarStartUtc(14)

  // Busca estatísticas
  const [
    todayOrders,
    todayRevenue,
    pendingOrders,
    totalProducts,
    recentOrders,
    allPendingOrders,
    tenant,
    yesterdayOrders,
    yesterdayRevenue,
    weekOrders,
    weekRevenue,
    lastWeekOrders,
    lastWeekRevenue,
    weekOrdersList,
    deliveredToday,
  ] = await Promise.all([
    prisma.order.count({
      where: {
        tenantId,
        createdAt: {
          gte: todayStart,
        },
      },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: {
          gte: todayStart,
        },
        status: {
          not: OrderStatus.CANCELLED,
        },
      },
      _sum: { total: true },
    }),
    prisma.order.count({
      where: {
        tenantId,
        status: {
          in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PREPARING],
        },
      },
    }),
    prisma.product.count({
      where: { tenantId, isActive: true },
    }),
    prisma.order.findMany({
      where: { tenantId },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { name: true },
        },
      },
    }),
    prisma.order.findMany({
      where: {
        tenantId,
        status: {
          in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY],
        },
      },
      select: {
        status: true,
        total: true,
      },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { balance: true },
    }),
    prisma.order.count({
      where: {
        tenantId,
        createdAt: {
          gte: yesterdayStart,
          lt: todayStart,
        },
      },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: {
          gte: yesterdayStart,
          lt: todayStart,
        },
        status: { not: OrderStatus.CANCELLED },
      },
      _sum: { total: true },
    }),
    prisma.order.count({
      where: {
        tenantId,
        createdAt: { gte: weekStart },
        status: { not: OrderStatus.CANCELLED },
      },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: { gte: weekStart },
        status: { not: OrderStatus.CANCELLED },
      },
      _sum: { total: true },
    }),
    prisma.order.count({
      where: {
        tenantId,
        createdAt: {
          gte: lastWeekStart,
          lt: weekStart,
        },
        status: { not: OrderStatus.CANCELLED },
      },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: {
          gte: lastWeekStart,
          lt: weekStart,
        },
        status: { not: OrderStatus.CANCELLED },
      },
      _sum: { total: true },
    }),
    prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: weekStart },
        status: { not: OrderStatus.CANCELLED },
      },
      select: {
        total: true,
        subtotal: true,
        deliveryFee: true,
        discount: true,
      },
    }),
    prisma.order.findMany({
      where: {
        tenantId,
        createdAt: { gte: todayStart },
        status: OrderStatus.DELIVERED,
        deliveredAt: { not: null },
      },
      select: {
        createdAt: true,
        deliveredAt: true,
      },
    }),
  ])

  // Produtos mais vendidos (últimos 30 dias)
  const topProducts = await getTopProductsByTenant(tenantId, 5, 30)

  const chartsRangeStart = analyticsRangeUtcFromDays(30).start
  const ordersForCharts = await prisma.order.findMany({
    where: {
      tenantId,
      createdAt: {
        gte: chartsRangeStart,
      },
      status: {
        not: OrderStatus.CANCELLED,
      },
    },
    include: {
      items: {
        include: {
          product: {
            select: {
              name: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  })

  // Busca pedidos de hoje para o relatório de caixa
  const todayOrdersList = await prisma.order.findMany({
    where: {
      tenantId,
      createdAt: { gte: todayStart },
      status: { not: OrderStatus.CANCELLED }
    },
    include: {
      items: {
        include: {
          product: {
            select: {
              name: true
            }
          }
        }
      }
    }
  })

  const dailyDre = {
    grossRevenue: todayOrdersList.reduce((sum, order) => sum + order.total, 0),
    subtotalItems: todayOrdersList.reduce((sum, order) => sum + order.subtotal, 0),
    deliveryFees: todayOrdersList.reduce((sum, order) => sum + (order.deliveryFee || 0), 0),
    discounts: todayOrdersList.reduce((sum, order) => sum + (order.discount || 0), 0),
    avgTicket: todayOrdersList.length > 0
      ? todayOrdersList.reduce((sum, order) => sum + order.total, 0) / todayOrdersList.length
      : 0,
  }

  const weeklyDre = {
    grossRevenue: weekOrdersList.reduce((sum, order) => sum + order.total, 0),
    subtotalItems: weekOrdersList.reduce((sum, order) => sum + order.subtotal, 0),
    deliveryFees: weekOrdersList.reduce((sum, order) => sum + (order.deliveryFee || 0), 0),
    discounts: weekOrdersList.reduce((sum, order) => sum + (order.discount || 0), 0),
    avgTicket: weekOrdersList.length > 0
      ? weekOrdersList.reduce((sum, order) => sum + order.total, 0) / weekOrdersList.length
      : 0,
  }

  const weeklyPreviousRevenue = lastWeekRevenue._sum.total || 0
  const weeklyVariation = weeklyPreviousRevenue > 0
    ? ((weeklyDre.grossRevenue - weeklyPreviousRevenue) / weeklyPreviousRevenue) * 100
    : 0

  const todayRevenueValue = todayRevenue._sum.total || 0
  const dailyTargetReference =
    (weekRevenue._sum.total || 0) > 0
      ? (weekRevenue._sum.total || 0) / 7
      : Math.max(yesterdayRevenue._sum.total || 0, 1)
  const dailyTargetPct = Math.min((todayRevenueValue / dailyTargetReference) * 100, 999)
  const dailyTargetRemaining = Math.max(dailyTargetReference - todayRevenueValue, 0)

  const avgDeliveryMinutes =
    deliveredToday.length > 0
      ? deliveredToday.reduce((acc, order) => {
          const deliveredAt = order.deliveredAt
          if (!deliveredAt) return acc
          return acc + (deliveredAt.getTime() - order.createdAt.getTime()) / 60000
        }, 0) / deliveredToday.length
      : 0

  const avgDeliveryLabel =
    deliveredToday.length > 0
      ? `${Math.max(1, Math.round(avgDeliveryMinutes))} min`
      : 'Sem entregas hoje'

  return (
    <div className="w-full">
      <div className="mb-6 mobile-title-padding">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Operação
        </p>
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mt-1">
          Visão geral
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Pedidos, salão e caixa do dia — use o menu <strong className="font-medium">Operação</strong> e{' '}
          <strong className="font-medium">Salão</strong> para o detalhe.
        </p>
      </div>

      <PendingOrdersAlert count={allPendingOrders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED').length} />

      <OperationalDashboard data={operationalData} />

      <NewOrdersBlock tenantId={tenantId} />

      <div className="mb-6">
        <QuickActions tenantId={tenantId} />
      </div>

      <details className="mb-6 group">
        <summary className="cursor-pointer list-none flex items-center justify-between rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-3 text-sm font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50">
          <span>Análises e relatórios</span>
          <span className="text-xs font-normal text-gray-500 group-open:hidden">Expandir métricas, DRE e gráficos</span>
        </summary>
        <div className="mt-4 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
            <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Meta do Dia (referência 7d)</h3>
            <p className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">
              {dailyTargetPct.toFixed(0)}%
            </p>
            <p className="text-xs mt-1 text-gray-500 dark:text-gray-400">
              {formatCurrency(todayRevenueValue)} de {formatCurrency(dailyTargetReference)}
            </p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
            <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Ticket Médio Hoje</h3>
            <p className="text-xl md:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(dailyDre.avgTicket)}
            </p>
            <p className="text-xs mt-1 text-gray-500 dark:text-gray-400">
              {todayOrders} pedidos hoje
            </p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
            <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Tempo Médio até Entrega</h3>
            <p className="text-xl md:text-2xl font-bold text-indigo-600 dark:text-indigo-400">{avgDeliveryLabel}</p>
          </div>
        </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
          <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Pedidos Hoje</h3>
          <p className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{todayOrders}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
          <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Receita Hoje</h3>
          <p className="text-xl md:text-2xl font-bold text-green-600 dark:text-green-400">
            {formatCurrency(todayRevenue._sum.total || 0)}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
          <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Pendentes</h3>
          <p className="text-xl md:text-2xl font-bold text-blue-600 dark:text-blue-400">{pendingOrders}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
          <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Esta Semana</h3>
          <p className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{weekOrders} pedidos</p>
          <p className="text-xs mt-1 text-green-600 dark:text-green-400">
            {formatCurrency(weekRevenue._sum.total || 0)}
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-w-0">
          <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Produtos ativos</h3>
          <p className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white">{totalProducts}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">DRE do Dia</h3>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Receita bruta</span>
              <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(dailyDre.grossRevenue)}</span>
            </div>
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Subtotal itens</span>
              <span>{formatCurrency(dailyDre.subtotalItems)}</span>
            </div>
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Taxas de entrega</span>
              <span>{formatCurrency(dailyDre.deliveryFees)}</span>
            </div>
            <div className="flex items-center justify-between text-red-600 dark:text-red-400">
              <span>Descontos</span>
              <span>- {formatCurrency(dailyDre.discounts)}</span>
            </div>
            <div className="pt-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between font-semibold text-gray-900 dark:text-white">
              <span>Ticket médio</span>
              <span>{formatCurrency(dailyDre.avgTicket)}</span>
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">DRE da Semana</h3>
            <span className={`text-xs font-semibold ${weeklyVariation >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
              {weeklyPreviousRevenue > 0 ? `${weeklyVariation >= 0 ? '+' : ''}${weeklyVariation.toFixed(1)}%` : 'Sem base anterior'}
            </span>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Receita bruta</span>
              <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(weeklyDre.grossRevenue)}</span>
            </div>
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Subtotal itens</span>
              <span>{formatCurrency(weeklyDre.subtotalItems)}</span>
            </div>
            <div className="flex items-center justify-between text-gray-600 dark:text-gray-400">
              <span>Taxas de entrega</span>
              <span>{formatCurrency(weeklyDre.deliveryFees)}</span>
            </div>
            <div className="flex items-center justify-between text-red-600 dark:text-red-400">
              <span>Descontos</span>
              <span>- {formatCurrency(weeklyDre.discounts)}</span>
            </div>
            <div className="pt-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between font-semibold text-gray-900 dark:text-white">
              <span>Ticket médio</span>
              <span>{formatCurrency(weeklyDre.avgTicket)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Linha 2: Saldo + Horário de pico lado a lado */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Link href="/withdrawals" className="lg:col-span-2">
          <div className="h-full bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 p-4 md:p-5 rounded-xl shadow-sm border border-green-100 dark:border-green-800/50 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 dark:bg-green-900/50 rounded-lg">
                  <Wallet className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400">Saldo disponível</h3>
                  <p className="text-2xl md:text-3xl font-bold text-green-700 dark:text-green-300">
                    {formatCurrency(tenant?.balance ?? 0)}
                  </p>
                </div>
              </div>
              <span className="text-sm font-medium text-green-600 dark:text-green-400">Ver saques →</span>
            </div>
          </div>
        </Link>
        <div className="lg:col-span-1 min-w-0">
          <PeakHoursWidget />
        </div>
      </div>

      {/* Produtos mais vendidos */}
      {topProducts.length > 0 && (
        <div className="mb-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-500" />
                Produtos mais vendidos (30 dias)
              </h2>
              <Link
                href="/menu/editor"
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                Ver todos
              </Link>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {topProducts.map((p, i) => (
                <Link
                  key={p.productId}
                  href={`/products?edit=${encodeURIComponent(p.productId)}`}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                >
                  <span className="text-lg font-bold text-gray-400 dark:text-gray-500 w-6">
                    {i + 1}º
                  </span>
                  {p.image ? (
                    <div className="relative w-12 h-12 rounded-lg overflow-hidden flex-shrink-0">
                      <Image
                        src={p.image}
                        alt={p.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-gray-200 dark:bg-gray-700 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white truncate">
                      {p.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {p.quantity} vendidos · {formatCurrency(p.revenue)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="tenant-panel-table-wrap overflow-hidden rounded-2xl shadow-lg shadow-gray-200/30 dark:shadow-none">
        <div className="border-b border-gray-200/80 px-5 py-4 dark:border-gray-700">
          <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-white">Pedidos Recentes</h2>
        </div>
        {recentOrders.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-500 dark:text-gray-400">Nenhum pedido ainda.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Pedido
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Cliente
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Total
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Data
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/80">
                {recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      #{order.orderNumber}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      <div className="flex flex-col">
                        <span>{order.user?.name || order.customerName || 'Cliente não cadastrado'}</span>
                        {order.scheduledFor && (
                          <span className="text-[11px] text-blue-600 dark:text-blue-400">
                            Agendado: {formatDateTime(order.scheduledFor)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        order.status === OrderStatus.DELIVERED ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300' :
                        order.status === OrderStatus.CANCELLED ? 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300' :
                        'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
                      }`}>
                        {ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {formatDate(order.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm">
                      <PrintOrderButton orderId={order.id} orderNumber={order.orderNumber} reprint />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-8">
        <SalesInsights period="week" />
      </div>

      <div className="mt-8">
        <DashboardChartsLazy orders={ordersForCharts} period="30d" />
      </div>
        </div>
      </details>
    </div>
  )
}
