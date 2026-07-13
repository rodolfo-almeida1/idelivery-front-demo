'use client'

import { useState, useEffect, useCallback } from 'react'
import { OrderStatus } from '@prisma/client'
import { formatCurrency } from '@/lib/utils/format'
import { AlertCircle, Package, Truck } from 'lucide-react'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { OrdersByStatusModal } from '@/components/tenant/OrdersByStatusModal'

interface Order {
  status: OrderStatus
  total: number
}

interface OrderStatusCardsProps {
  orders: Order[]
  tenantId: string
}

type ModalCard = 'pending' | 'preparing' | 'out_for_delivery' | null

export function OrderStatusCards({ orders: initialOrders, tenantId }: OrderStatusCardsProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders)
  const [modalOpen, setModalOpen] = useState<ModalCard>(null)

  const fetchOrders = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders?tenantId=${tenantId}&statuses=PENDING,CONFIRMED,PREPARING,READY,OUT_FOR_DELIVERY`)
      if (response.ok) {
        const data = await response.json()
        if (data.orders) {
          setOrders(data.orders.map((o: any) => ({
            status: o.status,
            total: o.total,
          })))
        }
      }
    } catch (err) {
      console.error('Erro ao atualizar pedidos:', err)
    }
  }, [tenantId])

  // Atualiza quando recebe novos pedidos ou mudanças via Server-Sent Events
  useRealtimeOrders(
    (newOrder) => {
      fetchOrders()
    },
    (changedOrders) => {
      fetchOrders()
    }
  )

  // Atualiza quando recebe novos dados iniciais do servidor
  useEffect(() => {
    setOrders(initialOrders)
  }, [initialOrders])

  // Polling de fallback a cada 10 segundos (caso o SSE não funcione)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchOrders()
    }, 10000)

    return () => clearInterval(interval)
  }, [fetchOrders])

  // Agrupa pedidos por status
  // Em Análise: PENDING + CONFIRMED (pedidos recém-chegados, aguardando ir pra produção)
  const pendingOrders = orders.filter(o => o.status === OrderStatus.PENDING || o.status === OrderStatus.CONFIRMED)
  const preparingOrders = orders.filter(o => o.status === OrderStatus.PREPARING || o.status === OrderStatus.READY)
  const outForDeliveryOrders = orders.filter(o => o.status === OrderStatus.OUT_FOR_DELIVERY)

  // Calcula totais
  const pendingTotal = pendingOrders.reduce((sum, o) => sum + o.total, 0)
  const preparingTotal = preparingOrders.reduce((sum, o) => sum + o.total, 0)
  const outForDeliveryTotal = outForDeliveryOrders.reduce((sum, o) => sum + o.total, 0)

  const cards: Array<{
    status: OrderStatus
    label: string
    count: number
    total: number
    color: string
    textColor: string
    iconColor: string
    bgIcon: string
    icon: typeof AlertCircle
    modalKey: ModalCard
    statusesParam: string
    ordersPagePath: string
  }> = [
    {
      status: OrderStatus.PENDING,
      label: 'Em Análise',
      count: pendingOrders.length,
      total: pendingTotal,
      color: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800',
      textColor: 'text-red-800 dark:text-red-300',
      iconColor: 'text-red-600 dark:text-red-400',
      bgIcon: 'bg-red-100 dark:bg-red-900/40',
      icon: AlertCircle,
      modalKey: 'pending',
      statusesParam: 'PENDING,CONFIRMED',
      ordersPagePath: '/orders?status=PENDING&status=CONFIRMED',
    },
    {
      status: OrderStatus.PREPARING,
      label: 'Em Produção',
      count: preparingOrders.length,
      total: preparingTotal,
      color: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800',
      textColor: 'text-blue-800 dark:text-blue-300',
      iconColor: 'text-blue-600 dark:text-blue-400',
      bgIcon: 'bg-blue-100 dark:bg-blue-900/40',
      icon: Package,
      modalKey: 'preparing',
      statusesParam: 'PREPARING,READY',
      ordersPagePath: '/orders?status=PREPARING&status=READY',
    },
    {
      status: OrderStatus.OUT_FOR_DELIVERY,
      label: 'Saiu para Entrega',
      count: outForDeliveryOrders.length,
      total: outForDeliveryTotal,
      color: 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800',
      textColor: 'text-green-800 dark:text-green-300',
      iconColor: 'text-green-600 dark:text-green-400',
      bgIcon: 'bg-green-100 dark:bg-green-900/40',
      icon: Truck,
      modalKey: 'out_for_delivery',
      statusesParam: 'OUT_FOR_DELIVERY',
      ordersPagePath: '/orders?status=OUT_FOR_DELIVERY',
    },
  ]

  const currentCard = modalOpen ? cards.find((c) => c.modalKey === modalOpen) : null

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 tenant-dashboard-grid">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <button
              key={card.status}
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setModalOpen(card.modalKey)
              }}
              className={`${card.color} border-2 rounded-xl p-4 hover:shadow-md transition-all duration-200 cursor-pointer relative text-left w-full min-h-[100px]`}
              data-order-status-card
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`${card.bgIcon} p-2 rounded-lg`}>
                  <Icon className={`h-5 w-5 ${card.iconColor}`} />
                </div>
                {card.count > 0 && (
                  <div className={`w-2 h-2 ${card.bgIcon} rounded-full animate-pulse`}></div>
                )}
              </div>
              <div className="space-y-1">
                <h3 className={`text-sm font-medium ${card.textColor}`}>{card.label}</h3>
                <div className="flex items-baseline justify-between">
                  <span className={`text-2xl font-bold ${card.textColor}`}>{card.count}</span>
                  <span className={`text-sm font-medium ${card.textColor}`}>
                    {formatCurrency(card.total)}
                  </span>
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {currentCard && (
        <OrdersByStatusModal
          isOpen={modalOpen !== null}
          onClose={() => setModalOpen(null)}
          title={currentCard.label}
          statusesParam={currentCard.statusesParam}
          tenantId={tenantId}
          ordersPagePath={currentCard.ordersPagePath}
        />
      )}
    </>
  )
}

