'use client'

import { useState } from 'react'
import { OrderStatus, OrderType } from '@prisma/client'
import { Button } from '@/components/ui/button'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { canChangeStatus, getNextStatus } from '@/lib/workflows/order-status-flow'
import { toast } from '@/hooks/useToast'
import { Loader2 } from 'lucide-react'

interface OrderStatusButtonsProps {
  orderId: string
  orderNumber: string
  currentStatus: OrderStatus
  orderType: OrderType
  businessType: string | null | undefined
  onStatusUpdated: (newStatus: OrderStatus) => void
}

function effectiveNextStatus(
  current: OrderStatus,
  orderType: OrderType,
  businessType: string | null
): OrderStatus | null {
  if (
    current === OrderStatus.READY &&
    (orderType === OrderType.PICKUP || orderType === OrderType.DINE_IN)
  ) {
    return OrderStatus.DELIVERED
  }
  return getNextStatus(current, businessType)
}

export function OrderStatusButtons({
  orderId,
  orderNumber,
  currentStatus,
  orderType,
  businessType,
  onStatusUpdated,
}: OrderStatusButtonsProps) {
  const [pending, setPending] = useState<OrderStatus | null>(null)

  const bt = businessType ?? null
  const next = effectiveNextStatus(currentStatus, orderType, bt)
  const canCancel = canChangeStatus(currentStatus, OrderStatus.CANCELLED, bt)

  const patchStatus = async (status: OrderStatus) => {
    setPending(status)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ title: data.error || 'Não foi possível atualizar o status', variant: 'destructive' })
        return
      }
      const mpRef = data.mercadoPagoRefund as
        | { attempted?: boolean; ok?: boolean; error?: string }
        | undefined
      let description = `Pedido #${orderNumber} → ${ORDER_STATUS_LABELS[status]}`
      if (status === OrderStatus.CANCELLED && mpRef?.attempted) {
        if (mpRef.ok) {
          description += '. Estorno no Mercado Pago processado; o cliente recebe conforme regras do banco/emissor.'
        } else if (mpRef.error) {
          description += `. Atenção: estorno MP não concluído — ${mpRef.error}`
        }
      }
      toast({
        title: 'Status atualizado',
        description,
        variant: status === OrderStatus.CANCELLED && mpRef?.attempted && !mpRef.ok ? 'destructive' : 'success',
      })
      onStatusUpdated(status)
    } catch {
      toast({ title: 'Erro de rede ao atualizar status', variant: 'destructive' })
    } finally {
      setPending(null)
    }
  }

  if (currentStatus === OrderStatus.DELIVERED || currentStatus === OrderStatus.CANCELLED) {
    return null
  }

  return (
    <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700 flex flex-wrap gap-3">
      {next && (
        <Button
          className="bg-blue-600 hover:bg-blue-700"
          disabled={!!pending}
          onClick={() => patchStatus(next)}
        >
          {pending === next ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Atualizando...
            </>
          ) : (
            <>Marcar como {ORDER_STATUS_LABELS[next]}</>
          )}
        </Button>
      )}
      {canCancel && (
        <Button variant="outline" disabled={!!pending} onClick={() => patchStatus(OrderStatus.CANCELLED)}>
          {pending === OrderStatus.CANCELLED ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Cancelando...
            </>
          ) : (
            'Cancelar pedido'
          )}
        </Button>
      )}
    </div>
  )
}
