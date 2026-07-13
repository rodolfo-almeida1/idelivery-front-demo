import { prisma } from '@/lib/prisma/client'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { OrderStatus } from '@prisma/client'
import { Search, Calendar, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { AdminOrderStatusChanger } from '@/components/admin/AdminOrderStatusChanger'

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
}

const PAGE_SIZE = 100

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const tenantId = typeof searchParams.tenantId === 'string' ? searchParams.tenantId : undefined
  const status = typeof searchParams.status === 'string' ? (searchParams.status as OrderStatus) : undefined
  const query = typeof searchParams.q === 'string' ? searchParams.q.trim() : ''
  const dateFrom = typeof searchParams.dateFrom === 'string' ? searchParams.dateFrom : ''
  const dateTo = typeof searchParams.dateTo === 'string' ? searchParams.dateTo : ''
  const page = Math.max(1, parseInt(typeof searchParams.page === 'string' ? searchParams.page : '1') || 1)

  const exportHref = `/api/admin/export?kind=orders${tenantId ? `&tenantId=${encodeURIComponent(tenantId)}` : ''}${status ? `&status=${encodeURIComponent(status)}` : ''}${query ? `&q=${encodeURIComponent(query)}` : ''}`

  const where: Record<string, unknown> = {}
  if (tenantId) where.tenantId = tenantId
  if (status) where.status = status
  if (dateFrom) (where as any).createdAt = { ...((where as any).createdAt ?? {}), gte: new Date(dateFrom) }
  if (dateTo) (where as any).createdAt = { ...((where as any).createdAt ?? {}), lte: new Date(dateTo + 'T23:59:59Z') }
  if (query) {
    where.OR = [
      { orderNumber: { contains: query, mode: 'insensitive' } },
      { customerName: { contains: query, mode: 'insensitive' } },
      { customerPhone: { contains: query, mode: 'insensitive' } },
      { tenant: { name: { contains: query, mode: 'insensitive' } } },
    ]
  }

  const [orders, total, tenants, totalAmount] = await Promise.all([
    prisma.order.findMany({
      where: where as any,
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: {
        tenant: { select: { id: true, name: true, slug: true } },
      },
    }),
    prisma.order.count({ where: where as any }),
    prisma.tenant.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
    prisma.order.aggregate({
      where: { ...(where as any), status: { not: 'CANCELLED' } },
      _sum: { total: true },
    }),
  ])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const grandTotal = totalAmount._sum.total ?? 0

  const buildHref = (p: number) => {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (tenantId) params.set('tenantId', tenantId)
    if (status) params.set('status', status)
    if (dateFrom) params.set('dateFrom', dateFrom)
    if (dateTo) params.set('dateTo', dateTo)
    params.set('page', String(p))
    return `/admin/orders?${params.toString()}`
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">Pedidos Globais</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            {total.toLocaleString('pt-BR')} pedidos · Total (excl. cancelados): {formatCurrency(grandTotal)}
          </p>
        </div>
        <a
          href={exportHref}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          Exportar CSV
        </a>
      </div>

      <form className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 md:p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            name="q"
            defaultValue={query}
            placeholder="Buscar por pedido, cliente, telefone ou loja"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <select
          name="tenantId"
          defaultValue={tenantId || ''}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Todos os lojistas</option>
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
          ))}
        </select>

        <select
          name="status"
          defaultValue={status || ''}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Todos os status</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>

        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">De</label>
          <input name="dateFrom" type="date" defaultValue={dateFrom}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Até</label>
          <input name="dateTo" type="date" defaultValue={dateTo}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
        </div>

        <div className="md:col-span-2 flex items-end gap-2 justify-end">
          <Link href="/admin/orders" className="px-4 py-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
            Limpar
          </Link>
          <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white">
            Filtrar
          </button>
        </div>
      </form>

      {orders.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-12 text-center text-slate-500">
          Nenhum pedido encontrado para os filtros aplicados.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Pedido</th>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Loja</th>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Total</th>
                  <th className="px-5 py-4 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Data</th>
                  <th className="px-5 py-4 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-bold text-slate-900 dark:text-white">
                      #{order.orderNumber}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <Link href={`/admin/tenants/${order.tenant.id}`} className="text-xs font-semibold text-blue-600 hover:underline">
                        {order.tenant.name}
                      </Link>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-slate-300">
                      {order.customerName || 'Cliente'}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                        order.status === 'CANCELLED' ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' :
                        order.status === 'DELIVERED' ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' :
                        'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-sm font-semibold text-green-600 dark:text-green-400">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDateTime(order.createdAt)}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <AdminOrderStatusChanger
                        orderId={order.id}
                        currentStatus={order.status}
                        tenantId={order.tenant.id}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Paginação */}
          {totalPages > 1 && (
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Página {page} de {totalPages} · {total.toLocaleString('pt-BR')} pedidos
              </p>
              <div className="flex items-center gap-2">
                {page > 1 && (
                  <Link href={buildHref(page - 1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                )}
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const p = Math.max(1, Math.min(totalPages - 4, page - 2)) + i
                  return (
                    <Link key={p} href={buildHref(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${p === page ? 'bg-blue-600 text-white' : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                      {p}
                    </Link>
                  )
                })}
                {page < totalPages && (
                  <Link href={buildHref(page + 1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
