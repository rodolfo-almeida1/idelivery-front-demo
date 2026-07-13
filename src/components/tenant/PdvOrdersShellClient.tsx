'use client'

import { useCallback, useState } from 'react'
import { PdvOrdersToolbar } from '@/components/tenant/PdvOrdersToolbar'
import { PdvOrdersBoardClient } from '@/components/tenant/PdvOrdersBoardClient'
import { CreateOrderModal } from '@/components/tenant/CreateOrderModal'
import { useTenantPanelAnnouncements } from '@/contexts/TenantPanelContext'
import type { OrderSlaConfig } from '@/lib/orders/order-sla'
import type { SalaoSnapshot } from '@/lib/presencial/types'

type ActiveOrder = Parameters<typeof PdvOrdersBoardClient>[0]['pickupOrders'][number]

type Props = {
  tenantId: string
  tenantSlug?: string
  tenantLogo?: string | null
  businessType: string | null
  orderSlaConfig: OrderSlaConfig
  pickupOrders: ActiveOrder[]
  deliveryOrders: ActiveOrder[]
  salaoSnapshot: SalaoSnapshot | null
  presencialEnabled: boolean
  presencialEnviarCozinha?: boolean
  presencialBarEnabled?: boolean
  presencialImprimirComanda?: boolean
  initialPdvTab?: 'pickup' | 'delivery' | 'mesas'
  initialOpenNewBalcao?: boolean
}

export function PdvOrdersShellClient(props: Props) {
  const announcements = useTenantPanelAnnouncements()
  const [searchTerm, setSearchTerm] = useState('')
  const [orderModalOpen, setOrderModalOpen] = useState(false)
  const [editOrderId, setEditOrderId] = useState<string | null>(null)

  const openCreateOrder = useCallback(() => {
    setEditOrderId(null)
    setOrderModalOpen(true)
  }, [])

  const openEditOrder = useCallback((orderId: string) => {
    setEditOrderId(orderId)
    setOrderModalOpen(true)
  }, [])

  const closeOrderModal = useCallback(() => {
    setOrderModalOpen(false)
    setEditOrderId(null)
  }, [])

  return (
    <div className="w-full">
      <PdvOrdersToolbar
        tenantId={props.tenantId}
        tenantLogo={props.tenantLogo}
        announcements={announcements}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onNewOrder={openCreateOrder}
      />
      <PdvOrdersBoardClient
        {...props}
        searchQuery={searchTerm}
        onEditOrder={openEditOrder}
        initialTab={props.initialPdvTab}
        initialOpenNewBalcao={props.initialOpenNewBalcao}
      />
      <CreateOrderModal
        tenantId={props.tenantId}
        isOpen={orderModalOpen}
        onClose={closeOrderModal}
        editOrderId={editOrderId}
      />
    </div>
  )
}
