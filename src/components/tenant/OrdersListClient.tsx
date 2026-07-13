'use client'

import { useState, useTransition, useEffect, useCallback, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { OrderStatus } from '@prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/shared/Pagination'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { usePanelAttentionOrderHighlight } from '@/hooks/usePanelAttentionOrderHighlight'
import { toast } from '@/hooks/useToast'
import { OrderDetailModal } from '@/components/tenant/OrderDetailModal'
import { AssignDriverModal } from '@/components/tenant/AssignDriverModal'
import { PAYMENT_METHOD_LABELS, orderPaymentSummaryLine } from '@/lib/constants/payment-method'
import { Bike } from 'lucide-react'
import { OrderSourceBadge } from '@/components/tenant/OrderSourceBadge'

interface OrdersListClientProps {
  initialOrders: any[]
  total: number
  currentPage: number
  totalPages: number
  initialStatus?: OrderStatus | OrderStatus[]
  initialSearch?: string
  initialStartDate?: string
  initialEndDate?: string
  initialPaymentMethod?: string
}

export function OrdersListClient({
  initialOrders,
  total,
  currentPage,
  totalPages,
  initialStatus,
  initialSearch,
  initialStartDate,
  initialEndDate,
  initialPaymentMethod,
}: OrdersListClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [orders, setOrders] = useState(initialOrders)
  const [search, setSearch] = useState(initialSearch || '')
  
  // Se initialStatus for array, pegamos o primeiro para o select, 
  // ou deixamos vazio se for um filtro complexo do dashboard
  const [status, setStatus] = useState<OrderStatus | undefined>(
    Array.isArray(initialStatus) ? undefined : initialStatus
  )
  const [startDate, setStartDate] = useState(initialStartDate || '')
  const [endDate, setEndDate] = useState(initialEndDate || '')
  const [paymentMethod, setPaymentMethod] = useState(initialPaymentMethod || '')
  const [assigningDriver, setAssigningDriver] = useState<string | null>(null)
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null)
  const { highlightClass } = usePanelAttentionOrderHighlight()

  // Lista e filtros vêm do servidor conforme a URL — sem isto a tabela fica desatualizada após mudar ?status= etc.
  useEffect(() => {
    setOrders(initialOrders)
  }, [initialOrders])

  useEffect(() => {
    setSearch(initialSearch || '')
    setStatus(Array.isArray(initialStatus) ? undefined : initialStatus)
    setStartDate(initialStartDate || '')
    setEndDate(initialEndDate || '')
    setPaymentMethod(initialPaymentMethod || '')
  }, [initialSearch, initialStatus, initialStartDate, initialEndDate, initialPaymentMethod])

  const filtersRef = useRef({
    search,
    status,
    startDate,
    endDate,
    paymentMethod,
  })
  filtersRef.current = { search, status, startDate, endDate, paymentMethod }

  const pushOrdersUrl = useCallback(
    (patch: Partial<{
      search: string
      status: OrderStatus | undefined
      startDate: string
      endDate: string
      paymentMethod: string
    }>) => {
      const f = filtersRef.current
      const next = {
        search: patch.search !== undefined ? patch.search : f.search,
        status: patch.status !== undefined ? patch.status : f.status,
        startDate: patch.startDate !== undefined ? patch.startDate : f.startDate,
        endDate: patch.endDate !== undefined ? patch.endDate : f.endDate,
        paymentMethod: patch.paymentMethod !== undefined ? patch.paymentMethod : f.paymentMethod,
      }
      if (patch.search !== undefined) setSearch(patch.search)
      if (patch.status !== undefined) setStatus(patch.status)
      if (patch.startDate !== undefined) setStartDate(patch.startDate)
      if (patch.endDate !== undefined) setEndDate(patch.endDate)
      if (patch.paymentMethod !== undefined) setPaymentMethod(patch.paymentMethod)

      const params = new URLSearchParams()
      if (next.search.trim()) params.set('search', next.search.trim())
      if (next.status) params.set('status', next.status)
      if (next.startDate) params.set('startDate', next.startDate)
      if (next.endDate) params.set('endDate', next.endDate)
      if (next.paymentMethod) params.set('paymentMethod', next.paymentMethod)
      params.set('page', '1')
      const qs = params.toString()
      startTransition(() => {
        router.push(qs ? `/orders?${qs}` : '/orders')
      })
    },
    [router, startTransition]
  )

  // Campo de busca: debounce para não disparar a cada tecla
  useEffect(() => {
    const fromUrl = searchParams.get('search') || ''
    if (search.trim() === fromUrl.trim()) return
    const t = setTimeout(() => {
      pushOrdersUrl({ search })
    }, 400)
    return () => clearTimeout(t)
  }, [search, searchParams, pushOrdersUrl])

  // Atualiza lista quando recebe novo pedido via SSE
  useRealtimeOrders(
    (newOrder) => {
      toast({
        title: 'Novo Pedido!',
        description: `Pedido ${newOrder.orderNumber} recebido - ${formatCurrency(newOrder.total)}`,
      })
      router.refresh()
    },
    (changedOrders) => {
      router.refresh()
    }
  )

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('page', page.toString())
    startTransition(() => {
      router.push(`/orders?${params.toString()}`)
    })
  }

  const clearFilters = () => {
    setSearch('')
    setStatus(undefined)
    setStartDate('')
    setEndDate('')
    setPaymentMethod('')
    startTransition(() => {
      router.push('/orders')
    })
  }

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.PENDING:
      case OrderStatus.CONFIRMED:
        return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
      case OrderStatus.PREPARING:
      case OrderStatus.READY:
        return 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300'
      case OrderStatus.OUT_FOR_DELIVERY:
        return 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300'
      case OrderStatus.DELIVERED:
        return 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
      case OrderStatus.CANCELLED:
        return 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300'
      default:
        return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
    }
  }

  return (
    <div className="space-y-6">
      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
          <div className="md:col-span-2">
            <Input
              placeholder="Buscar por número, cliente ou telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
          </div>
          <div>
            <select
              value={status || ''}
              onChange={(e) => {
                const v = e.target.value
                const next = v ? (v as OrderStatus) : undefined
                pushOrdersUrl({ status: next })
              }}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
            >
              <option value="">Todos os status</option>
              {Object.entries(ORDER_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => pushOrdersUrl({ startDate: e.target.value })}
              placeholder="Data inicial"
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
          </div>
          <div>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => pushOrdersUrl({ endDate: e.target.value })}
              placeholder="Data final"
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
          </div>
          <div>
            <select
              value={paymentMethod}
              onChange={(e) => pushOrdersUrl({ paymentMethod: e.target.value })}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
            >
              <option value="">Todos pagamentos</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex gap-2 mt-4 flex-wrap items-center">
          {isPending && (
            <span className="text-sm text-gray-500 dark:text-gray-400">A atualizar…</span>
          )}
          {(search || status || startDate || endDate || paymentMethod) && (
            <Button variant="outline" onClick={clearFilters} disabled={isPending}>
              Limpar Filtros
            </Button>
          )}
        </div>
      </div>

      {/* Lista de Pedidos */}
      {orders.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center border border-gray-100 dark:border-gray-700">
          <p className="text-gray-500 dark:text-gray-400">Nenhum pedido encontrado.</p>
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Pedido
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Cliente
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Tipo
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Total
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Pagamento
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Status
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Data
                    </th>
                    <th className="px-6 py-4 text-right text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700">
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      className={`hover:bg-blue-50/50 dark:hover:bg-gray-700 transition-colors ${highlightClass(order.id)}`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {order.orderNumber}
                          </span>
                          <OrderSourceBadge source={order.orderSource} />
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {order.user?.name || order.customerName || 'Cliente não cadastrado'}
                        </div>
                        {order.customerPhone && (
                          <div className="text-sm text-gray-500 dark:text-gray-400">{order.customerPhone}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {order.type === 'DELIVERY' ? 'Entrega' : order.type === 'PICKUP' ? 'Retirada' : 'Balcão'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-700 dark:text-gray-300 max-w-[200px]">
                        <span className="line-clamp-2" title={orderPaymentSummaryLine(order)}>
                          {orderPaymentSummaryLine(order)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 rounded text-xs ${getStatusColor(order.status)}`}>
                          {ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {formatDateTime(order.createdAt)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center gap-2 justify-end">
                          {(order.status === 'PREPARING' || order.status === 'READY' || order.status === 'OUT_FOR_DELIVERY') && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setAssigningDriver(order.id)}
                              className="dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                            >
                              <Bike className="h-4 w-4 mr-1" />
                              {order.deliveryDriver ? 'Trocar' : 'Atribuir'}
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailOrderId(order.id)}
                            className="px-3 py-1 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-700 transition-all shadow-md hover:shadow-lg font-semibold"
                          >
                            Ver Detalhes
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-4">
            {orders.map((order) => (
              <div
                key={order.id}
                className={`bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-4 ${highlightClass(order.id)}`}
              >
                <div className="flex items-start justify-between mb-3 gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                        Pedido #{order.orderNumber}
                      </h3>
                      <OrderSourceBadge source={order.orderSource} />
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                      {order.user?.name || order.customerName || 'Cliente não cadastrado'}
                    </p>
                    {order.customerPhone && (
                      <p className="text-sm text-gray-500 dark:text-gray-400">{order.customerPhone}</p>
                    )}
                  </div>
                  <span className={`px-2 py-1 rounded text-xs flex-shrink-0 ml-2 ${getStatusColor(order.status)}`}>
                    {ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-3 text-sm">
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">Tipo:</span>
                    <span className="ml-2 font-medium text-gray-900 dark:text-white">
                      {order.type === 'DELIVERY' ? 'Entrega' : order.type === 'PICKUP' ? 'Retirada' : 'Balcão'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 dark:text-gray-400">Total:</span>
                    <span className="ml-2 font-bold text-gray-900 dark:text-white">
                      {formatCurrency(order.total)}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-gray-500 dark:text-gray-400">Pagamento:</span>
                    <span className="ml-2 font-medium text-gray-900 dark:text-white text-xs leading-snug">
                      {orderPaymentSummaryLine(order)}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                  {formatDateTime(order.createdAt)}
                </div>
                {order.deliveryDriver && (
                  <div className="mb-3 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      Entregador: <span className="font-semibold">{order.deliveryDriver?.name || 'N/A'}</span>
                    </p>
                  </div>
                )}
                <div className="flex gap-2">
                  {(order.status === 'PREPARING' || order.status === 'READY' || order.status === 'OUT_FOR_DELIVERY') && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAssigningDriver(order.id)}
                      className="flex-1 dark:border-gray-600 dark:text-white dark:hover:bg-gray-700"
                    >
                      <Bike className="h-4 w-4 mr-1" />
                      {order.deliveryDriver ? 'Trocar' : 'Atribuir'}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailOrderId(order.id)}
                    className="flex-1 text-center px-4 py-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-700 transition-all shadow-md hover:shadow-lg font-semibold"
                  >
                    Ver Detalhes
                  </button>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              totalItems={total}
              itemsPerPage={20}
            />
          )}
        </>
      )}

      <OrderDetailModal orderId={detailOrderId} onClose={() => setDetailOrderId(null)} />

      {assigningDriver && (
        <AssignDriverModal
          orderId={assigningDriver}
          currentDriverId={orders.find((o) => o.id === assigningDriver)?.deliveryDriverId || null}
          onDriverAssigned={() => {
            router.refresh()
            setAssigningDriver(null)
          }}
          onClose={() => setAssigningDriver(null)}
        />
      )}
    </div>
  )
}


