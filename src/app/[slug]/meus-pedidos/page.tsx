'use client'

import Image from 'next/image'
import { useState, useEffect, type FormEvent } from 'react'
import { useParams } from 'next/navigation'
import { formatCurrency } from '@/lib/utils/format'
import { ptBR } from 'date-fns/locale'
import { formatInTimeZone } from 'date-fns-tz'
import { APP_TIME_ZONE } from '@/lib/utils/brazil-time'
import { ORDER_STATUS_LABELS } from '@/lib/constants/order-status'
import { OrderStatus } from '@prisma/client'
import { Package, Clock, CheckCircle, XCircle, Truck, AlertCircle, Star, RotateCcw } from 'lucide-react'
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'
import { OrderReviewModal } from '@/components/client/OrderReviewModal'
import { toast } from '@/hooks/useToast'
import { customerNameStorageKey, customerPhoneStorageKey, sessionWaKey } from '@/lib/constants/customer-storage'
import { formatBrazilPhoneForInput, normalizeDigits } from '@/lib/utils/brazil-phone'

const CART_KEY_PREFIX = 'idelivery-cart-'

interface Order {
  id: string
  orderNumber: string
  status: OrderStatus
  total: number
  createdAt: string
  scheduledFor?: string | null
  items: Array<{
    id: string
    product: {
      id: string
      name: string
      image: string | null
    }
    quantity: number
    unitPrice?: number
    totalPrice: number
    variants?: Array<{ name: string; price: number }>
    extras?: Array<{ name: string; price: number }>
  }>
  statusHistory?: Array<{
    id: string
    status: OrderStatus
    createdAt: string
    notes: string | null
  }>
}

export default function MeusPedidosPage() {
  const params = useParams()
  const slug = params.slug as string
  const [orders, setOrders] = useState<Order[]>([])
  const [tenantId, setTenantId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [needsIdentification, setNeedsIdentification] = useState(false)
  const [identificationError, setIdentificationError] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null)
  const [reviewOrderNumber, setReviewOrderNumber] = useState<string>('')

  const fetchOrders = async (phone?: string) => {
    try {
      setLoading(true)
      const phoneParam = phone?.trim()
      const response = await fetch(
        `/api/orders/my-orders?tenantSlug=${encodeURIComponent(slug)}${phoneParam ? `&customerPhone=${encodeURIComponent(phoneParam)}` : ''}`
      )
      if (response.ok) {
        const data = await response.json()
        setOrders(data.orders || [])
        if (data.tenantId) setTenantId(data.tenantId)
      }
    } catch (error) {
      console.error('Erro ao buscar pedidos:', error)
    } finally {
      setLoading(false)
    }
  }

  const handlePedirNovamente = (order: Order) => {
    if (!tenantId || typeof window === 'undefined') return
    const variantSum = (item: Order['items'][0]) =>
      (item.variants || []).reduce((s, v) => s + v.price, 0)
    const extraSum = (item: Order['items'][0]) =>
      (item.extras || []).reduce((s, e) => s + e.price, 0)
    const cartItems = order.items.map((item) => {
      const unitPrice = item.unitPrice ?? item.totalPrice / item.quantity
      const basePrice = unitPrice - variantSum(item) - extraSum(item)
      return {
        productId: item.product.id,
        productName: item.product.name,
        productImage: item.product.image,
        quantity: item.quantity,
        price: basePrice,
        variants: (item.variants || []).map((v) => ({ id: v.name, name: v.name, price: v.price })),
        extras: (item.extras || []).map((e) => ({ id: e.name, name: e.name, price: e.price })),
      }
    })
    const payload = { items: cartItems, deliveryFee: 0, discount: 0, couponCode: null }
    localStorage.setItem(CART_KEY_PREFIX + tenantId, JSON.stringify(payload))
    toast({ title: 'Carrinho preenchido!', description: 'Itens do pedido adicionados. Confira e finalize.', variant: 'success' })
    window.location.href = `/${slug}`
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const savedPhone =
      localStorage.getItem(customerPhoneStorageKey(slug)) ||
      sessionStorage.getItem(sessionWaKey(slug)) ||
      ''
    const savedName = localStorage.getItem(customerNameStorageKey(slug)) || ''
    setCustomerPhone(savedPhone)
    setCustomerName(savedName)
    if (normalizeDigits(savedPhone).length < 10 || savedName.trim().length < 2) {
      setNeedsIdentification(true)
      setLoading(false)
      return
    }
    setNeedsIdentification(false)
    fetchOrders(savedPhone)
  }, [slug])

  const handleIdentifyCustomer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (typeof window === 'undefined') return

    const name = customerName.trim().replace(/\s+/g, ' ')
    const formattedPhone = formatBrazilPhoneForInput(customerPhone)
    const digits = normalizeDigits(formattedPhone)

    if (digits.length < 10) {
      setIdentificationError('Informe um WhatsApp válido para acompanhar seus pedidos.')
      return
    }

    if (name.length < 2) {
      setIdentificationError('Informe seu nome para a loja identificar você.')
      return
    }

    localStorage.setItem(customerPhoneStorageKey(slug), formattedPhone)
    localStorage.setItem(customerNameStorageKey(slug), name)
    try {
      sessionStorage.setItem(sessionWaKey(slug), digits)
    } catch {
      /* ignore */
    }

    setCustomerPhone(formattedPhone)
    setCustomerName(name)
    setIdentificationError('')
    setNeedsIdentification(false)
    fetchOrders(formattedPhone)
  }

  // Atualiza pedidos em tempo real
  useRealtimeOrders(
    (newOrder) => {
      if (newOrder) {
        fetchOrders(customerPhone)
      }
    },
    (changedOrders) => {
      if (changedOrders && changedOrders.length > 0) {
        fetchOrders(customerPhone)
      }
    }
  )

  const getStatusIcon = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.PENDING:
        return <AlertCircle className="h-5 w-5 text-yellow-500" />
      case OrderStatus.CONFIRMED:
      case OrderStatus.PREPARING:
        return <Clock className="h-5 w-5 text-blue-500" />
      case OrderStatus.OUT_FOR_DELIVERY:
        return <Truck className="h-5 w-5 text-blue-500" />
      case OrderStatus.DELIVERED:
        return <CheckCircle className="h-5 w-5 text-green-500" />
      case OrderStatus.CANCELLED:
        return <XCircle className="h-5 w-5 text-red-500" />
      default:
        return <Package className="h-5 w-5 text-gray-500" />
    }
  }

  const getStatusColor = (status: OrderStatus) => {
    switch (status) {
      case OrderStatus.PENDING:
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case OrderStatus.CONFIRMED:
      case OrderStatus.PREPARING:
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case OrderStatus.OUT_FOR_DELIVERY:
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case OrderStatus.DELIVERED:
        return 'bg-green-100 text-green-800 border-green-200'
      case OrderStatus.CANCELLED:
        return 'bg-red-100 text-red-800 border-red-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getTimelineSteps = (order: Order) => {
    const steps = [
      { status: OrderStatus.PENDING, label: 'Pedido Recebido', icon: AlertCircle },
      { status: OrderStatus.CONFIRMED, label: 'Confirmado', icon: CheckCircle },
      { status: OrderStatus.PREPARING, label: 'Em Preparo', icon: Clock },
      { status: OrderStatus.OUT_FOR_DELIVERY, label: 'Saiu para Entrega', icon: Truck },
      { status: OrderStatus.DELIVERED, label: 'Entregue', icon: CheckCircle },
    ]

    const currentStatusIndex = steps.findIndex(s => s.status === order.status)
    
    return steps.map((step, index) => {
      const isCompleted = index <= currentStatusIndex
      const isCurrent = index === currentStatusIndex
      const statusHistory = order.statusHistory?.find(sh => sh.status === step.status)
      
      return {
        ...step,
        isCompleted,
        isCurrent,
        completedAt: statusHistory?.createdAt,
      }
    })
  }

  if (needsIdentification) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-6">
        <div className="mx-auto max-w-md">
          <a href={`/${slug}`} className="mb-6 inline-flex text-sm font-semibold text-gray-600 hover:text-gray-900">
            ← Voltar ao cardápio
          </a>
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h1 className="text-2xl font-bold text-gray-900">Identifique-se</h1>
            <p className="mt-2 text-sm text-gray-500">
              Informe seu WhatsApp e nome para localizarmos seus pedidos e enviarmos atualizações de status.
            </p>

            <form onSubmit={handleIdentifyCustomer} className="mt-6 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-gray-800">Seu número de WhatsApp</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(formatBrazilPhoneForInput(event.target.value))}
                  placeholder="(__) _____-____"
                  className="h-12 w-full rounded-xl border border-gray-300 px-4 text-base font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-gray-800">Seu nome e sobrenome</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Nome e sobrenome"
                  className="h-12 w-full rounded-xl border border-gray-300 px-4 text-base font-medium outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </label>

              {identificationError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                  {identificationError}
                </p>
              )}

              <button
                type="submit"
                className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold text-white transition hover:bg-blue-700"
              >
                Avançar
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Carregando seus pedidos...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Meus Pedidos</h1>

        {orders.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <Package className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 text-lg mb-2">Você ainda não fez nenhum pedido</p>
            <a
              href={`/${slug}`}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              Ver cardápio →
            </a>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => {
              const timelineSteps = getTimelineSteps(order)
              return (
                <div
                  key={order.id}
                  className="bg-white rounded-lg shadow overflow-hidden"
                >
                  <div className="p-6 border-b border-gray-200">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">
                          Pedido #{order.orderNumber}
                        </h3>
                        <p className="text-sm text-gray-500 mt-1">
                          {formatInTimeZone(
                            new Date(order.createdAt),
                            APP_TIME_ZONE,
                            "dd 'de' MMMM 'de' yyyy 'às' HH:mm",
                            { locale: ptBR }
                          )}
                        </p>
                        {order.scheduledFor && (
                          <p className="text-sm text-blue-600 mt-1">
                            Agendado para{' '}
                            {formatInTimeZone(
                              new Date(order.scheduledFor),
                              APP_TIME_ZONE,
                              "dd/MM/yyyy 'às' HH:mm",
                              { locale: ptBR }
                            )}
                          </p>
                        )}
                      </div>
                      <div className={`px-4 py-2 rounded-lg border ${getStatusColor(order.status)}`}>
                        <div className="flex items-center gap-2">
                          {getStatusIcon(order.status)}
                          <span className="font-medium">
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total:</span>
                      <span className="text-xl font-bold text-gray-900">
                        {formatCurrency(order.total)}
                      </span>
                    </div>
                  </div>

                  {/* Timeline */}
                  <div className="p-6 bg-gray-50">
                    <h4 className="text-sm font-semibold text-gray-700 mb-4">Acompanhamento</h4>
                    <div className="space-y-4">
                      {timelineSteps.map((step, index) => {
                        const Icon = step.icon
                        return (
                          <div key={index} className="flex items-start gap-4">
                            <div
                              className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                                step.isCompleted
                                  ? 'bg-green-500 text-white'
                                  : 'bg-gray-200 text-gray-400'
                              }`}
                            >
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="flex-1 pt-2">
                              <p
                                className={`font-medium ${
                                  step.isCurrent
                                    ? 'text-blue-600'
                                    : step.isCompleted
                                    ? 'text-gray-900'
                                    : 'text-gray-400'
                                }`}
                              >
                                {step.label}
                              </p>
                              {step.completedAt && (
                                <p className="text-xs text-gray-500 mt-1">
                                  {formatInTimeZone(
                                    new Date(step.completedAt),
                                    APP_TIME_ZONE,
                                    "dd/MM/yyyy 'às' HH:mm",
                                    { locale: ptBR }
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Itens do Pedido */}
                  <div className="p-6">
                    <h4 className="text-sm font-semibold text-gray-700 mb-4">Itens do Pedido</h4>
                    <div className="space-y-3">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-4">
                          {item.product.image && (
                            <Image
                              src={item.product.image}
                              alt={item.product.name}
                              width={64}
                              height={64}
                              className="w-16 h-16 rounded-lg object-cover"
                            />
                          )}
                          <div className="flex-1">
                            <p className="font-medium text-gray-900">{item.product.name}</p>
                            <p className="text-sm text-gray-500">
                              Quantidade: {item.quantity}
                            </p>
                          </div>
                          <p className="font-semibold text-gray-900">
                            {formatCurrency(item.totalPrice)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pedir novamente + Avaliar */}
                  <div className="p-6 border-t border-gray-200 flex flex-col sm:flex-row gap-3">
                    <button
                      onClick={() => handlePedirNovamente(order)}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 rounded-lg font-semibold transition-all"
                    >
                      <RotateCcw className="w-5 h-5" />
                      Pedir novamente
                    </button>
                    {order.status === OrderStatus.DELIVERED && (
                      <button
                        onClick={() => {
                          setReviewOrderId(order.id)
                          setReviewOrderNumber(order.orderNumber)
                        }}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-yellow-400 to-yellow-500 text-white rounded-lg font-semibold hover:from-yellow-500 hover:to-yellow-600 transition-all shadow-md hover:shadow-lg"
                      >
                        <Star className="w-5 h-5" />
                        Avaliar Pedido
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal de Avaliação */}
      {reviewOrderId && (
        <OrderReviewModal
          orderId={reviewOrderId}
          orderNumber={reviewOrderNumber}
          isOpen={!!reviewOrderId}
          onClose={() => {
            setReviewOrderId(null)
            setReviewOrderNumber('')
          }}
          onReviewSubmitted={() => {
            fetchOrders(customerPhone)
          }}
        />
      )}
    </div>
  )
}

