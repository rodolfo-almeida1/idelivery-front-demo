import { getEffectiveTenantIdForLayout } from '@/lib/auth/impersonation'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { PdvOrdersShellClient } from '@/components/tenant/PdvOrdersShellClient'
import { buildOrderSlaConfig } from '@/lib/orders/order-sla'
import { buildSalaoSnapshot } from '@/lib/presencial/build-salao-snapshot'

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
]

type PdvSearchParams = {
  tab?: string
  balcao?: string
}

export default async function PdvPage({
  searchParams,
}: {
  searchParams?: PdvSearchParams
}) {
  const tenantId = await getEffectiveTenantIdForLayout()
  if (!tenantId) redirect('/login')

  const initialPdvTab =
    searchParams?.tab === 'mesas'
      ? ('mesas' as const)
      : searchParams?.tab === 'delivery'
        ? ('delivery' as const)
        : undefined
  const initialOpenNewBalcao = searchParams?.balcao === 'nova'

  const [orders, tenant] = await Promise.all([
    prisma.order.findMany({
      where: {
        tenantId,
        status: { in: ACTIVE_STATUSES },
      },
      orderBy: { createdAt: 'desc' },
      take: 120,
      include: {
        user: { select: { name: true } },
        deliveryDriver: { select: { name: true } },
        items: { select: { quantity: true } },
      },
    }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        slug: true,
        logo: true,
        presencialEnabled: true,
        presencialEnviarCozinha: true,
        presencialBarEnabled: true,
        presencialImprimirComanda: true,
        businessType: true,
        defaultEstimatedDeliveryMinutes: true,
        defaultEstimatedPickupMinutes: true,
      },
    }),
  ])

  const salaoSnapshot = tenant?.presencialEnabled
    ? await buildSalaoSnapshot(prisma, tenantId)
    : null

  const orderSlaConfig = buildOrderSlaConfig({
    defaultEstimatedDeliveryMinutes: tenant?.defaultEstimatedDeliveryMinutes,
    defaultEstimatedPickupMinutes: tenant?.defaultEstimatedPickupMinutes,
  })

  const mappedOrders = orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    type: order.type,
    total: order.total,
    customerName: order.user?.name || order.customerName || null,
    customerPhone: order.customerPhone || null,
    createdAt: order.createdAt.toISOString(),
    deliveryDriverName: order.deliveryDriver?.name || null,
    itemsCount: order.items.reduce((acc, item) => acc + item.quantity, 0),
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    cardCheckoutMode: order.cardCheckoutMode,
    partialPaymentEnabled: order.partialPaymentEnabled,
    upfrontPaidAmount: order.upfrontPaidAmount,
    remainingDueAmount: order.remainingDueAmount,
    deliveryAddress: order.deliveryAddress,
    deliveryCity: order.deliveryCity,
    orderSource: order.orderSource,
    scheduledFor: order.scheduledFor?.toISOString() ?? null,
    commercialType: order.commercialType,
    partyUnits: order.partyUnits,
  }))

  const pickupOrders = mappedOrders.filter((o) => o.type === 'PICKUP')
  const deliveryOrders = mappedOrders.filter((o) => o.type === 'DELIVERY')
  return (
    <PdvOrdersShellClient
      tenantId={tenantId}
      tenantSlug={tenant?.slug ?? ''}
      tenantLogo={tenant?.logo ?? null}
      businessType={tenant?.businessType ?? null}
      orderSlaConfig={orderSlaConfig}
      pickupOrders={pickupOrders}
      deliveryOrders={deliveryOrders}
      salaoSnapshot={salaoSnapshot}
      presencialEnabled={Boolean(tenant?.presencialEnabled)}
      presencialEnviarCozinha={tenant?.presencialEnviarCozinha ?? false}
      presencialBarEnabled={tenant?.presencialBarEnabled ?? false}
      presencialImprimirComanda={tenant?.presencialImprimirComanda ?? false}
      initialPdvTab={initialPdvTab}
      initialOpenNewBalcao={initialOpenNewBalcao}
    />
  )
}

