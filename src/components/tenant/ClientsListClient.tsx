'use client'

import { useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { formatCurrency } from '@/lib/utils/format'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/shared/Pagination'
import { User, Gift, ExternalLink, X } from 'lucide-react'

interface Client {
  id: string
  name: string
  email: string
  phone: string | null
  userId: string | null
  orderCount: number
  totalSpent: number
  lastOrderAt: Date
  lastOrderNumber: string
  loyaltyPoints: number
}

interface ClientsListClientProps {
  initialClients: Client[]
  total: number
  currentPage: number
  totalPages: number
  initialSearch?: string
  initialSortBy?: string
}

type ClientHistoryResponse = {
  client: {
    id: string
    name: string
    email: string
    phone: string | null
    orderCount: number
    totalSpent: number
    loyaltyPoints: number
  }
  orders: Array<{
    id: string
    orderNumber: string
    status: string
    paymentMethod: string | null
    total: number
    createdAt: string
    items: Array<{ quantity: number; product: { name: string } }>
  }>
}

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  ONLINE: 'Online',
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  PREPARING: 'Em preparo',
  READY: 'Pronto',
  OUT_FOR_DELIVERY: 'Saiu para entrega',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
}

export function ClientsListClient({
  initialClients,
  total,
  currentPage,
  totalPages,
  initialSearch,
  initialSortBy = 'lastOrder',
}: ClientsListClientProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [search, setSearch] = useState(initialSearch || '')
  const [sortBy, setSortBy] = useState(initialSortBy)
  const [historyClientId, setHistoryClientId] = useState<string | null>(null)
  const [historyData, setHistoryData] = useState<ClientHistoryResponse | null>(null)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const handleSearch = () => {
    const params = new URLSearchParams(searchParams.toString())
    if (search) params.set('search', search)
    else params.delete('search')
    params.set('sortBy', sortBy)
    params.set('page', '1')
    startTransition(() => router.push(`/clients?${params.toString()}`))
  }

  const handlePageChange = (page: number) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('page', String(page))
    startTransition(() => router.push(`/clients?${params.toString()}`))
  }

  const formatDate = (d: Date) =>
    new Date(d).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })

  const formatDateTime = (d: string | Date) =>
    new Date(d).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  const openHistoryModal = async (clientId: string) => {
    setHistoryClientId(clientId)
    setHistoryLoading(true)
    setHistoryError('')
    setHistoryData(null)
    try {
      const response = await fetch(`/api/clients/${encodeURIComponent(clientId)}/history`, { credentials: 'include' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Erro ao carregar histórico')
      setHistoryData(data as ClientHistoryResponse)
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Erro ao carregar histórico')
    } finally {
      setHistoryLoading(false)
    }
  }

  const closeHistoryModal = () => {
    setHistoryClientId(null)
    setHistoryData(null)
    setHistoryError('')
    setHistoryLoading(false)
  }

  return (
    <div className="space-y-6">
      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-4 md:p-6 border border-gray-100 dark:border-gray-700">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <Input
              placeholder="Buscar por nome, e-mail ou telefone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
            >
              <option value="lastOrder">Último pedido</option>
              <option value="orders">Mais pedidos</option>
              <option value="total">Maior gasto</option>
            </select>
            <Button onClick={handleSearch} disabled={isPending}>
              Buscar
            </Button>
          </div>
        </div>
      </div>

      {/* Lista */}
      {!initialClients || initialClients.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center border border-gray-100 dark:border-gray-700">
          <User className="h-16 w-16 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400">Nenhum cliente encontrado.</p>
        </div>
      ) : (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Cliente
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Pedidos
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Total gasto
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Pontos
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Último pedido
                    </th>
                    <th className="px-6 py-4 text-right text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {initialClients.map((client) => (
                    <tr
                      key={client.id}
                      className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                      onClick={() => openHistoryModal(client.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openHistoryModal(client.id)
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Abrir histórico de ${client.name}`}
                    >
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-medium text-gray-900 dark:text-white">
                            {client.name}
                          </div>
                          {client.email && (
                            <div className="text-sm text-gray-500 dark:text-gray-400">
                              {client.email}
                            </div>
                          )}
                          {client.phone && (
                            <div className="text-xs text-gray-400 dark:text-gray-500">
                              {client.phone}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">
                        {client.orderCount}
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                        {formatCurrency(client.totalSpent)}
                      </td>
                      <td className="px-6 py-4">
                        {client.loyaltyPoints > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-sm">
                            <Gift className="h-3.5 w-3.5" />
                            {client.loyaltyPoints} pts
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(client.lastOrderAt)}
                        <div className="text-xs">#{client.lastOrderNumber.replace('#', '')}</div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openHistoryModal(client.id)
                          }}
                          className="text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium"
                        >
                          Ver histórico
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

      {historyClientId ? (
        <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
          <button type="button" className="absolute inset-0 bg-black/55" onClick={closeHistoryModal} />
          <div className="relative z-[1] flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900 sm:rounded-2xl">
            <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {historyData?.client?.name || 'Histórico do cliente'}
                </h3>
                {historyData?.client ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {historyData.client.orderCount} pedido(s) · {formatCurrency(historyData.client.totalSpent)}
                  </p>
                ) : null}
              </div>
              <Button type="button" size="icon" variant="ghost" onClick={closeHistoryModal}>
                <X className="h-4 w-4" />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {historyLoading ? <p className="text-sm text-gray-500">Carregando histórico...</p> : null}
              {!historyLoading && historyError ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{historyError}</p> : null}
              {!historyLoading && !historyError && historyData ? (
                historyData.orders.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                    Nenhum pedido encontrado para este cliente.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {historyData.orders.map((order) => (
                      <a
                        key={order.id}
                        href={`/orders/${order.id}`}
                        className="block rounded-lg border border-gray-200 p-3 transition hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="font-medium text-gray-900 dark:text-white">#{order.orderNumber.replace('#', '')}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400">{formatDateTime(order.createdAt)}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              {order.items.slice(0, 3).map((i) => `${i.quantity}x ${i.product.name}`).join(', ')}
                              {order.items.length > 3 ? ` +${order.items.length - 3} itens` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-xs sm:text-sm">
                            <span className="rounded-full bg-gray-100 px-2 py-1 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                              {order.paymentMethod ? PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod : 'Não informado'}
                            </span>
                            <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                              {STATUS_LABELS[order.status] || order.status}
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(order.total)}</span>
                            <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                )
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
