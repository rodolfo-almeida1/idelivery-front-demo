import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'
import Link from 'next/link'
import { ArrowLeft, User, Gift } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'
import { ClientOrderHistory } from '@/components/tenant/ClientOrderHistory'

interface PageProps {
  params: { id: string }
}

export default async function ClientDetailPage({ params }: PageProps) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const normalizePhone = (value: string | null | undefined) => String(value || '').replace(/\D/g, '')
  const maskPhone = (phone: string) => {
    if (phone.length === 11) return `(${phone.slice(0, 2)}) ${phone.slice(2, 7)}-${phone.slice(7)}`
    if (phone.length === 10) return `(${phone.slice(0, 2)}) ${phone.slice(2, 6)}-${phone.slice(6)}`
    return phone
  }

  const idParam = decodeURIComponent(params.id)
  const phoneFromParam = idParam.startsWith('phone:') ? normalizePhone(idParam.slice(6)) : ''

  const tenantCustomer = await prisma.tenantCustomer.findFirst({
    where: phoneFromParam
      ? { tenantId, phone: phoneFromParam }
      : { id: params.id, tenantId },
    select: { id: true, name: true, email: true, phone: true },
  })

  const legacyUser = tenantCustomer
    ? null
    : await prisma.user.findUnique({
        where: { id: params.id, role: 'CLIENT' },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          city: true,
        },
      })

  if (!tenantCustomer && !legacyUser) redirect('/clients')

  const customerPhoneNormalized = tenantCustomer
    ? normalizePhone(tenantCustomer.phone)
    : phoneFromParam || normalizePhone(legacyUser?.phone)

  const orderFilters: Prisma.OrderWhereInput[] = []
  if (legacyUser) orderFilters.push({ userId: legacyUser.id })
  if (customerPhoneNormalized) {
    orderFilters.push({ customerPhone: { contains: customerPhoneNormalized.slice(-8) } })
  }

  if (orderFilters.length === 0) redirect('/clients')

  const rawOrders = await prisma.order.findMany({
    where: {
      tenantId,
      status: { not: 'CANCELLED' },
      OR: orderFilters,
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      items: {
        include: {
          product: { select: { name: true } },
        },
      },
    },
  })

  const orders = rawOrders
    .filter((order) => {
      if (legacyUser && order.userId === legacyUser.id) return true
      if (customerPhoneNormalized && normalizePhone(order.customerPhone) === customerPhoneNormalized) return true
      return false
    })
    .slice(0, 50)

  const stats = {
    _count: orders.length,
    _sum: { total: orders.reduce((acc, o) => acc + o.total, 0) },
  }

  const loyaltyPoints = legacyUser
    ? await prisma.loyaltyPoints.aggregate({
        where: {
          userId: legacyUser.id,
          program: { tenantId },
        },
        _sum: { points: true },
      })
    : { _sum: { points: 0 } }

  const totalPoints = loyaltyPoints._sum.points ?? 0
  const displayName = tenantCustomer?.name || legacyUser?.name || orders[0]?.customerName || 'Cliente'
  const displayEmail = tenantCustomer?.email || legacyUser?.email || orders[0]?.customerEmail || ''
  const displayPhone = customerPhoneNormalized ? maskPhone(customerPhoneNormalized) : null

  return (
    <div className="w-full">
      <div className="mb-4 md:mb-6 mobile-title-padding">
        <Link
          href="/clients"
          className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Clientes
        </Link>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <User className="h-8 w-8" />
              {displayName}
            </h1>
            {displayEmail && <p className="text-gray-600 dark:text-gray-400 mt-1">{displayEmail}</p>}
            {displayPhone && (
              <p className="text-sm text-gray-500 dark:text-gray-500">{displayPhone}</p>
            )}
          </div>
          <div className="flex gap-4">
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700 min-w-[120px]">
              <p className="text-xs text-gray-500 dark:text-gray-400">Pedidos</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {stats._count}
              </p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700 min-w-[120px]">
              <p className="text-xs text-gray-500 dark:text-gray-400">Total gasto</p>
              <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                {formatCurrency(stats._sum.total ?? 0)}
              </p>
            </div>
            {totalPoints > 0 && (
              <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-100 dark:border-amber-800/50 min-w-[120px]">
                <p className="text-xs text-amber-700 dark:text-amber-400">Pontos</p>
                <p className="text-2xl font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                  <Gift className="h-5 w-5" />
                  {totalPoints}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <ClientOrderHistory orders={orders} />
    </div>
  )
}
