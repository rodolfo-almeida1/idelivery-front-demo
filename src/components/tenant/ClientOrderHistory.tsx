'use client'

import Link from 'next/link'
import { formatCurrency } from '@/lib/utils/format'
import { Package } from 'lucide-react'

interface Order {
  id: string
  orderNumber: string
  status: string
  paymentMethod: string | null
  total: number
  createdAt: Date
  items: Array<{
    quantity: number
    product: { name: string }
  }>
}

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Dinheiro',
  PIX: 'PIX',
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT_CARD: 'Cartão de débito',
  ONLINE: 'Online',
}

interface ClientOrderHistoryProps {
  orders: Order[]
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

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300',
  CONFIRMED: 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300',
  PREPARING: 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300',
  READY: 'bg-cyan-100 dark:bg-cyan-900/30 text-cyan-800 dark:text-cyan-300',
  OUT_FOR_DELIVERY: 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300',
  DELIVERED: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300',
  CANCELLED: 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300',
}

export function ClientOrderHistory({ orders }: ClientOrderHistoryProps) {
  const formatDate = (d: Date) =>
    new Date(d).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          Histórico de pedidos
        </h2>
      </div>
      {orders.length === 0 ? (
        <div className="p-12 text-center text-gray-500 dark:text-gray-400">
          <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
          Nenhum pedido ainda.
        </div>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-gray-700">
          {orders.map((order) => (
            <Link
              key={order.id}
              href={`/orders/${order.id}`}
              className="block px-4 py-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="font-medium text-gray-900 dark:text-white">
                    #{order.orderNumber.replace('#', '')}
                  </div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    {formatDate(order.createdAt)}
                  </div>
                  <div className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                    {order.items
                      .slice(0, 3)
                      .map((i) => `${i.quantity}x ${i.product.name}`)
                      .join(', ')}
                    {order.items.length > 3 && ` +${order.items.length - 3} itens`}
                  </div>
                </div>
                <div className="flex items-center gap-3 sm:gap-4">
                  <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                    {order.paymentMethod ? PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod : 'Não informado'}
                  </span>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      STATUS_COLORS[order.status] || 'bg-gray-100 dark:bg-gray-700'
                    }`}
                  >
                    {STATUS_LABELS[order.status] || order.status}
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(order.total)}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
