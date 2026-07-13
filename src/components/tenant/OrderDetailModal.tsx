'use client'

import { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { OrderStatus } from '@prisma/client'
import { OrderDetailContent } from '@/components/tenant/OrderDetailContent'
import { OrderSourceBadge } from '@/components/tenant/OrderSourceBadge'
import { formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { TENANT_MODAL_Z } from '@/lib/constants/tenant-modal-z'

interface OrderDetailModalProps {
  orderId: string | null
  onClose: () => void
}

export function OrderDetailModal({ orderId, onClose }: OrderDetailModalProps) {
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [confirmingPayment, setConfirmingPayment] = useState(false)

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!orderId) return
      if (!silent) setLoading(true)
      try {
        const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' })
        if (!res.ok) {
          if (res.status === 404) {
            toast({ title: 'Pedido não encontrado', variant: 'destructive' })
            onClose()
          } else {
            toast({ title: 'Erro ao carregar pedido', variant: 'destructive' })
          }
          return
        }
        const data = await res.json()
        setOrder(data.order)
      } catch {
        toast({ title: 'Erro ao carregar pedido', variant: 'destructive' })
        onClose()
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [orderId, onClose]
  )

  useEffect(() => {
    if (!orderId) {
      setOrder(null)
      return
    }
    loadOrder()
  }, [orderId, loadOrder])

  useEffect(() => {
    if (!orderId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [orderId, onClose])

  if (!orderId) return null

  const handleConfirmPayment = async () => {
    if (!order?.id) return
    setConfirmingPayment(true)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus: 'paid' }),
      })
      if (res.ok) {
        toast({ title: 'Pagamento confirmado!', variant: 'success' })
        setOrder((prev: any) => (prev ? { ...prev, paymentStatus: 'paid' } : prev))
      } else {
        const data = await res.json().catch(() => ({}))
        toast({ title: data.error || 'Erro ao confirmar', variant: 'destructive' })
      }
    } catch {
      toast({ title: 'Erro ao confirmar pagamento', variant: 'destructive' })
    } finally {
      setConfirmingPayment(false)
    }
  }

  const handleStatusUpdated = async (newStatus: OrderStatus) => {
    setOrder((prev: any) => (prev ? { ...prev, status: newStatus } : prev))
  }

  return (
    <div
      className={`fixed inset-0 ${TENANT_MODAL_Z.orderDetail} flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 dark:bg-black/70"
        aria-label="Fechar modal"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-gray-50 dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden"
      >
        <div className="flex-shrink-0 flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">
              {order ? `Pedido #${order.orderNumber}` : 'Detalhes do pedido'}
            </h2>
            {order && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <OrderSourceBadge source={order.orderSource} hideCheckout={false} />
              </div>
            )}
            {order?.createdAt && (
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                {formatDateTime(order.createdAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex-shrink-0 p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {loading || !order ? (
            <div className="py-16 flex justify-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500" />
            </div>
          ) : (
            <OrderDetailContent
              order={order}
              confirmingPayment={confirmingPayment}
              onConfirmPayment={handleConfirmPayment}
              onStatusUpdated={handleStatusUpdated}
            />
          )}
        </div>
      </div>
    </div>
  )
}
