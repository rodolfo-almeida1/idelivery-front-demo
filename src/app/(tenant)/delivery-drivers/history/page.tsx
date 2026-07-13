'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { Bike, MapPin, DollarSign, Calendar, Search, Filter } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { OrderStatus } from '@prisma/client'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'

interface DeliveryHistory {
  id: string
  orderNumber: string
  driverName: string
  customerName: string
  deliveryAddress: string
  total: number
  commission: number
  status: OrderStatus
  assignedAt: string
  deliveredAt: string | null
}

export default function DeliveryHistoryPage() {
  const { data: session } = useSession()
  const [history, setHistory] = useState<DeliveryHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [driverFilter, setDriverFilter] = useState('')
  const [drivers, setDrivers] = useState<Array<{ id: string; name: string }>>([])

  useEffect(() => {
    loadHistory()
    loadDrivers()
  }, [])

  const loadDrivers = async () => {
    try {
      const response = await fetch('/api/delivery-drivers')
      if (response.ok) {
        const data = await response.json()
        setDrivers(data.drivers || [])
      }
    } catch (error) {
      console.error('Erro ao carregar entregadores:', error)
    }
  }

  const [stats, setStats] = useState<{
    avgDeliveryMinutes: number | null
    byDriver: Array<{ name: string; deliveries: number; commission: number }>
  } | null>(null)

  const loadHistory = async () => {
    try {
      const response = await fetch('/api/delivery-drivers/history')
      if (response.ok) {
        const data = await response.json()
        setHistory(data.history || [])
        setStats(data.stats || null)
      }
    } catch (error) {
      console.error('Erro ao carregar histórico:', error)
    } finally {
      setLoading(false)
    }
  }

  const filteredHistory = history.filter((item) => {
    const matchesSearch =
      !search ||
      item.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      item.customerName.toLowerCase().includes(search.toLowerCase()) ||
      item.driverName.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = !statusFilter || item.status === statusFilter
    const matchesDriver = !driverFilter || item.driverName === driverFilter

    return matchesSearch && matchesStatus && matchesDriver
  })

  const totalCommission = filteredHistory
    .filter((item) => item.status === 'DELIVERED')
    .reduce((sum, item) => sum + item.commission, 0)

  const totalDeliveries = filteredHistory.filter((item) => item.status === 'DELIVERED').length

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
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

  if (loading) {
    return (
      <div className="w-full">
        <div className="flex items-center justify-center min-h-[400px]">
          <p className="text-gray-500 dark:text-gray-400">Carregando histórico...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
          Histórico de Entregas
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
          Acompanhe todas as entregas realizadas pelos seus entregadores
        </p>
      </div>

      {/* Estatísticas */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center">
              <Bike className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total de Entregas</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{totalDeliveries}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/20 flex items-center justify-center">
              <DollarSign className="h-6 w-6 text-green-500" />
            </div>
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Comissões Totais</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatCurrency(totalCommission)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center">
              <Calendar className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Em Entrega</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {filteredHistory.filter((item) => item.status === OrderStatus.OUT_FOR_DELIVERY).length}
              </p>
            </div>
          </div>
        </div>

        {stats?.avgDeliveryMinutes != null && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/20 flex items-center justify-center">
                <MapPin className="h-6 w-6 text-amber-500" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Tempo médio de entrega</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {stats.avgDeliveryMinutes} min
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {stats?.byDriver && stats.byDriver.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 mb-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Resumo por entregador</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {stats.byDriver.map((d) => (
              <div key={d.name} className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                <p className="font-medium text-gray-900 dark:text-white">{d.name}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {d.deliveries} entregas · {formatCurrency(d.commission)} comissão
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Buscar por pedido, cliente ou entregador..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
          </div>
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus || '')}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
            >
              <option value="">Todos os status</option>
              <option value={OrderStatus.OUT_FOR_DELIVERY}>Em Entrega</option>
              <option value={OrderStatus.DELIVERED}>Entregue</option>
              <option value={OrderStatus.CANCELLED}>Cancelado</option>
            </select>
          </div>
          <div>
            <select
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="w-full h-10 rounded-md border border-input bg-background dark:bg-gray-700 dark:text-white dark:border-gray-600 px-3 py-2 text-sm"
            >
              <option value="">Todos os entregadores</option>
              {drivers.map((driver) => (
                <option key={driver.id} value={driver.name}>
                  {driver.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Lista de Histórico */}
      {filteredHistory.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow border border-gray-200 dark:border-gray-700 p-12 text-center">
          <Bike className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Nenhuma entrega encontrada</h3>
          <p className="text-gray-600 dark:text-gray-400">Não há entregas que correspondam aos filtros selecionados</p>
        </div>
      ) : (
        <div className="tenant-panel-table-wrap overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Pedido
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Entregador
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Cliente
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Endereço
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Total
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Comissão
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Data
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/80">
                {filteredHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      #{item.orderNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {item.driverName}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {item.customerName}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      <div className="flex items-center gap-1">
                        <MapPin className="h-4 w-4" />
                        <span className="max-w-xs truncate">{item.deliveryAddress}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      {formatCurrency(item.total)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600 dark:text-green-400">
                      {formatCurrency(item.commission)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded text-xs ${getStatusColor(item.status)}`}>
                        {ORDER_STATUS_LABELS[item.status] || item.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {item.deliveredAt ? formatDateTime(item.deliveredAt) : formatDateTime(item.assignedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}


