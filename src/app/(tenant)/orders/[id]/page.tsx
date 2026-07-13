'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { OrderDetailContent } from '@/components/tenant/OrderDetailContent'
import { OrderSourceBadge } from '@/components/tenant/OrderSourceBadge'
import { PrintOrderButton } from '@/components/tenant/PrintOrderButton'
import { formatDateTime } from '@/lib/utils/format'
import { toast } from '@/hooks/useToast'
import { OrderStatus } from '@prisma/client'

export default function OrderDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [confirmingPayment, setConfirmingPayment] = useState(false)
  const orderId = String(params.id || '')

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!orderId) return
      if (!silent) setLoading(true)
      try {
        const res = await fetch(`/api/orders/${orderId}`, { cache: 'no-store' })
        if (!res.ok) {
          if (res.status === 404) router.replace('/orders')
          return
        }
        const data = await res.json()
        setOrder(data.order)
      } catch {
        router.replace('/orders')
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [orderId, router]
  )

  useEffect(() => {
    loadOrder()
  }, [loadOrder])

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
        setOrder((prev: any) => ({ ...prev, paymentStatus: 'paid' }))
        await loadOrder(true)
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
    await loadOrder(true)
  }

  if (loading || !order) {
    return (
      <div className="w-full p-12 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto" />
      </div>
    )
  }

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Pedidos
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
              <span>Pedido #{order.orderNumber}</span>
              <OrderSourceBadge source={order.orderSource} />
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
              {formatDateTime(order.createdAt)}
            </p>
          </div>
          <PrintOrderButton
            orderId={order.id}
            orderNumber={order.orderNumber}
            reprint
            className="shrink-0"
          />
        </div>
      </div>

      <div className="space-y-6">
        <OrderDetailContent
          order={order}
          confirmingPayment={confirmingPayment}
          onConfirmPayment={handleConfirmPayment}
          onStatusUpdated={handleStatusUpdated}
        />
      </div>
    </div>
  )
}
