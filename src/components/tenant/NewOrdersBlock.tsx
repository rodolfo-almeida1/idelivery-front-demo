'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { ORDER_STATUS_LABELS, type OrderStatus } from '@/lib/constants/order-status'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { usePanelAttentionOrderHighlight } from '@/hooks/usePanelAttentionOrderHighlight'
import { Bell, ChevronRight, Loader2, ShoppingBag } from 'lucide-react'

interface OrderItem {
  id: string
  orderNumber: string
  status: OrderStatus
  total: number
  createdAt: string
  type?: string
  customerName?: string | null
  user?: { name: string | null } | null
}

interface NewOrdersBlockProps {
  tenantId: string
}

const LIMIT = 5

export function NewOrdersBlock({ tenantId }: NewOrdersBlockProps) {
  const [orders, setOrders] = useState<OrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const { highlightClass } = usePanelAttentionOrderHighlight()

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/orders?tenantId=${tenantId}&statuses=PENDING,CONFIRMED&full=1&page=1&limit=${LIMIT}`
      )
      if (res.ok) {
        const data = await res.json()
        setOrders(data.orders || [])
      }
    } catch (e) {
      console.error('Erro ao carregar últimos pedidos:', e)
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useRealtimeOrders(
    () => {
      fetchOrders()
    },
    () => {
      fetchOrders()
    }
  )

  if (loading) {
    return (
      <div className="mb-6 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center gap-2">
          <Bell className="h-5 w-5 text-amber-500" />
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Últimos pedidos recebidos
          </h2>
        </div>
        <div className="p-8 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      </div>
    )
  }

  return (
    <div className="mb-6 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/30">
            <Bell className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Últimos pedidos recebidos
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Pedidos em análise — atualizado em tempo real
            </p>
          </div>
        </div>
        {orders.length > 0 && (
          <Link
            href="/orders?status=PENDING&status=CONFIRMED"
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Ver todos em Análise
            <ChevronRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="p-6 text-center">
          <div className="inline-flex p-3 rounded-full bg-gray-100 dark:bg-gray-700 mb-3">
            <ShoppingBag className="h-8 w-8 text-gray-400 dark:text-gray-500" />
          </div>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Nenhum pedido em análise no momento.
          </p>
          <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">
            Novos pedidos aparecerão aqui automaticamente.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-700">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/orders/${order.id}`}
                className={`flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors ${highlightClass(order.id)}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                    <span className="text-sm font-bold text-amber-700 dark:text-amber-300">
                      #{order.orderNumber}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white truncate">
                      {order.user?.name || order.customerName || 'Cliente'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {formatDateTime(order.createdAt)}
                      {order.type && (
                        <span className="ml-1">
                          · {order.type === 'DELIVERY' ? 'Entrega' : order.type === 'PICKUP' ? 'Retirada' : 'Balcão'}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(order.total)}
                  </span>
                  <span className="px-2 py-0.5 rounded text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300">
                    {ORDER_STATUS_LABELS[order.status] || order.status}
                  </span>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
