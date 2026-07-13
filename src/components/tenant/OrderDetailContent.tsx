'use client'

import { MapPin, User, Phone, Package, CreditCard, Loader2, CheckCircle, Wallet } from 'lucide-react'
import { OrderStatus, OrderType } from '@prisma/client'
import { Button } from '@/components/ui/button'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { OrderSourceBadge } from '@/components/tenant/OrderSourceBadge'
import { orderPaymentSummaryLine } from '@/lib/constants/payment-method'
import { OrderStatusButtons } from '@/components/tenant/OrderStatusButtons'
import { formatStoredModifierLine } from '@/lib/orders/variant-display'
import { resolveOrderItemDisplayName } from '@/lib/orders/order-item-display-name'

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  DELIVERY: 'Entrega',
  PICKUP: 'Retirada',
  DINE_IN: 'Balcão / presencial',
}

interface OrderDetailContentProps {
  order: any
  confirmingPayment?: boolean
  onConfirmPayment?: () => void
  onStatusUpdated?: (newStatus: OrderStatus) => void
}

export function OrderDetailContent({
  order,
  confirmingPayment = false,
  onConfirmPayment,
  onStatusUpdated,
}: OrderDetailContentProps) {
  const showConfirmPayment =
    order?.paymentMethod === 'PIX' &&
    order?.paymentStatus === 'pending' &&
    order?.status !== 'CANCELLED'

  const paymentSummary = orderPaymentSummaryLine({
    paymentMethod: order?.paymentMethod,
    paymentStatus: order?.paymentStatus,
    cardCheckoutMode: order?.cardCheckoutMode,
  })

  const orderType = (order?.type as OrderType) || OrderType.DELIVERY

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2 mb-4 text-sm text-gray-600 dark:text-gray-400">
        <span className="font-medium text-gray-800 dark:text-gray-200">Canal</span>
        <OrderSourceBadge source={order?.orderSource} hideCheckout={false} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <span
          className={`px-3 py-1 rounded-full text-sm font-semibold ${
            order.status === 'DELIVERED'
              ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 ring-1 ring-green-200 dark:ring-green-800/60'
              : order.status === 'CANCELLED'
              ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800/60'
              : 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800/60'
          }`}
          style={{ transition: 'all 220ms ease' }}
        >
          {ORDER_STATUS_LABELS[order.status as OrderStatus] || order.status}
        </span>
        <div className="text-lg font-bold text-gray-900 dark:text-white">{formatCurrency(order.total)}</div>
      </div>

      <div className="mb-6 p-4 rounded-lg border bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-700">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
          <Wallet className="h-4 w-4" />
          Pagamento
        </h3>
        <p className="text-gray-900 dark:text-white font-semibold text-base">{paymentSummary}</p>
      </div>

      {order.paymentMethod === 'PIX' && (
        <div className="mb-6 p-4 rounded-lg border bg-gray-50 dark:bg-gray-900/50 border-gray-200 dark:border-gray-700">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
            <CreditCard className="h-4 w-4" />
            Pagamento PIX
          </h3>
          {order.paymentStatus === 'paid' ? (
            <p className="text-green-600 dark:text-green-400 font-medium flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Confirmado
            </p>
          ) : showConfirmPayment && onConfirmPayment ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-amber-600 dark:text-amber-400 font-medium text-sm sm:text-base">
                Aguardando confirmação. Cliente deve ter enviado o comprovante no WhatsApp.
              </p>
              <Button
                onClick={onConfirmPayment}
                disabled={confirmingPayment}
                className="bg-green-600 hover:bg-green-700"
              >
                {confirmingPayment ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Confirmando...
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Confirmar pagamento
                  </>
                )}
              </Button>
            </div>
          ) : (
            <p className="text-gray-600 dark:text-gray-400">Pendente</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div>
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-2">
            <User className="h-4 w-4" />
            Cliente
          </h3>
          <p className="font-medium text-gray-900 dark:text-white">
            {order.user?.name || order.customerName || 'Não informado'}
          </p>
          {order.customerPhone && (
            <p className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1 mt-1">
              <Phone className="h-3 w-3" />
              {order.customerPhone}
            </p>
          )}
          {order.customerEmail && (
            <p className="text-sm text-gray-600 dark:text-gray-400">{order.customerEmail}</p>
          )}
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">
            Tipo do pedido:{' '}
            <span className="font-medium text-gray-900 dark:text-white">
              {ORDER_TYPE_LABELS[orderType] || orderType}
            </span>
          </p>
          {order.scheduledFor && (
            <p className="text-sm text-blue-600 dark:text-blue-400 mt-2">
              Agendado para: {formatDateTime(order.scheduledFor)}
            </p>
          )}
        </div>
        {order.deliveryAddress && (
          <div>
            <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2 flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              Endereço
            </h3>
            <p className="text-gray-900 dark:text-white">
              {order.deliveryAddress}
              {order.deliveryCity && `, ${order.deliveryCity}`}
              {order.deliveryState && ` - ${order.deliveryState}`}
            </p>
          </div>
        )}
      </div>

      {order.deliveryDriver && (
        <div className="mb-6 p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Entregador:{' '}
            <span className="font-semibold">{order.deliveryDriver.name || '—'}</span>
          </p>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-3 flex items-center gap-2">
          <Package className="h-4 w-4" />
          Itens
        </h3>
        <div className="space-y-2">
          {order.items?.map((item: any) => (
            <div
              key={item.id}
              className="flex justify-between items-start py-2 border-b border-gray-100 dark:border-gray-700 last:border-0 gap-3"
            >
              <div className="min-w-0">
                <p className="font-medium text-gray-900 dark:text-white">
                  {item.quantity}x{' '}
                  {resolveOrderItemDisplayName(item.product?.name || 'Produto', item.notes)}
                </p>
                {item.variants?.length > 0 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {item.variants.map((v: any) => formatStoredModifierLine(v.name, v.price)).join(' · ')}
                  </p>
                )}
                {item.extras?.length > 0 && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    + {item.extras.map((e: any) => formatStoredModifierLine(e.name, e.price)).join(' · ')}
                  </p>
                )}
              </div>
              <p className="font-medium text-gray-900 dark:text-white flex-shrink-0">
                {formatCurrency(item.totalPrice)}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700 grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="text-gray-500 dark:text-gray-400">Subtotal:</span>
          <span className="ml-2 font-medium text-gray-900 dark:text-white">
            {formatCurrency(order.subtotal)}
          </span>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">Entrega:</span>
          <span className="ml-2 font-medium text-gray-900 dark:text-white">
            {formatCurrency(order.deliveryFee || 0)}
          </span>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">Desconto:</span>
          <span className="ml-2 font-medium text-gray-900 dark:text-white">
            - {formatCurrency(order.discount || 0)}
          </span>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">Total:</span>
          <span className="ml-2 font-bold text-gray-900 dark:text-white">{formatCurrency(order.total)}</span>
        </div>
      </div>

      {onStatusUpdated && (
        <OrderStatusButtons
          orderId={order.id}
          orderNumber={order.orderNumber}
          currentStatus={order.status as OrderStatus}
          orderType={orderType}
          businessType={order.tenant?.businessType}
          onStatusUpdated={onStatusUpdated}
        />
      )}
    </div>
  )
}
