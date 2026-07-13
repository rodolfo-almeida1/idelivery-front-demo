import { getOrdersByTenant } from '@/server/queries/order'
import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { OrderStatus } from '@prisma/client'
import { OrdersListClient } from '@/components/tenant/OrdersListClient'

interface OrdersPageProps {
  searchParams: {
    page?: string
    status?: string | string[]
    search?: string
    startDate?: string
    endDate?: string
    paymentMethod?: string
  }
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const page = parseInt(searchParams.page || '1')
  const statusParam = searchParams.status
  const status = Array.isArray(statusParam) 
    ? (statusParam as OrderStatus[]) 
    : (statusParam as OrderStatus | undefined)
  const search = searchParams.search
  const startDate = searchParams.startDate ? new Date(searchParams.startDate) : undefined
  const endDate = searchParams.endDate ? new Date(searchParams.endDate) : undefined
  const paymentMethod = searchParams.paymentMethod || undefined

  const result = await getOrdersByTenant(tenantId, {
    page,
    limit: 20,
    status,
    search,
    startDate,
    endDate,
    paymentMethod,
  })

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">Pedidos</h1>
        <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">Gerencie todos os pedidos da sua loja</p>
      </div>

      <OrdersListClient
        initialOrders={result.orders}
        total={result.total}
        currentPage={result.page}
        totalPages={result.totalPages}
        initialStatus={status}
        initialSearch={search}
        initialStartDate={searchParams.startDate}
        initialEndDate={searchParams.endDate}
        initialPaymentMethod={paymentMethod}
      />
    </div>
  )
}
