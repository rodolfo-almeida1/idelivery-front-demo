import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { listPendingOffersForPool } from '@/lib/driver-app/pool'
import { mapTenantStorePayload } from '@/lib/driver-app/tenant-store'

export async function GET(request: NextRequest) {
  const session = getDriverSessionFromRequest(request)
  if (!session || session.mode !== 'pool') {
    return NextResponse.json({ error: 'Somente entregadores da rede' }, { status: 403 })
  }

  const offers = await listPendingOffersForPool()
  return NextResponse.json({
    offers: offers.map((o) => ({
      id: o.id,
      orderId: o.orderId,
      expiresAt: o.expiresAt.toISOString(),
      tenant: mapTenantStorePayload(o.tenant),
      order: {
        id: o.order.id,
        orderNumber: o.order.orderNumber,
        customerName: o.order.customerName,
        deliveryAddress: o.order.deliveryAddress,
        deliveryLatitude: o.order.deliveryLatitude,
        deliveryLongitude: o.order.deliveryLongitude,
        total: o.order.total,
        deliveryFee: o.order.deliveryFee,
        createdAt: o.order.createdAt.toISOString(),
      },
    })),
  })
}
