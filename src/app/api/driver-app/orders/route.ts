import { NextRequest, NextResponse } from 'next/server'
import { getDriverSessionFromRequest } from '@/lib/driver-app/auth'
import { driverIdsForPoolAccount, resolveDriverContext } from '@/lib/driver-app/session'
import { mapTenantStorePayload } from '@/lib/driver-app/tenant-store'
import { prisma } from '@/lib/prisma/client'
import { logError } from '@/lib/monitoring/app-logger'
import { errorTracker } from '@/lib/monitoring/error-tracker'

export async function GET(request: NextRequest) {
  try {
    const session = getDriverSessionFromRequest(request)
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const ctx = await resolveDriverContext(session)
    if (!ctx) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const driverFilter =
      ctx.mode === 'pool'
        ? { deliveryDriverId: { in: await driverIdsForPoolAccount(ctx.account.phone) } }
        : { tenantId: ctx.tenantId, deliveryDriverId: ctx.driverId }

    const tenant = await prisma.tenant.findFirst({
      where: ctx.mode === 'store' ? { id: ctx.tenantId } : undefined,
      select: { defaultEstimatedDeliveryMinutes: true },
    })

    const orders = await prisma.order.findMany({
      where: {
        ...driverFilter,
        status: { in: ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] },
      },
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        deliveryAddress: true,
        deliveryLatitude: true,
        deliveryLongitude: true,
        subtotal: true,
        deliveryFee: true,
        discount: true,
        total: true,
        notes: true,
        paymentMethod: true,
        type: true,
        status: true,
        tenantId: true,
        createdAt: true,
        deliveredAt: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            storeLatitude: true,
            storeLongitude: true,
            storeStreet: true,
            storeNumber: true,
            storeComplement: true,
            storeNeighborhood: true,
            storeCity: true,
            storeState: true,
            storeZipCode: true,
          },
        },
        items: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            notes: true,
            product: { select: { name: true } },
            variants: { select: { name: true, price: true } },
            extras: { select: { name: true, price: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 120,
    })

    const enriched = await Promise.all(
      orders.map(async (order) => {
        const attemptsCount = await prisma.orderStatusHistory.count({
          where: {
            orderId: order.id,
            notes: { contains: '[DELIVERY_ATTEMPT]' },
          },
        })

        const etaEvent = await prisma.orderStatusHistory.findFirst({
          where: {
            orderId: order.id,
            notes: { contains: '[ETA_UPDATE]' },
          },
          orderBy: { createdAt: 'desc' },
          select: { notes: true },
        })

        const etaMatch = etaEvent?.notes?.match(/ETA_UPDATE\]\s*(\d+)/)
        const etaMinutes = etaMatch ? Number(etaMatch[1]) : null

        const estimate =
          tenant?.defaultEstimatedDeliveryMinutes ??
          (await prisma.tenant.findUnique({
            where: { id: order.tenantId },
            select: { defaultEstimatedDeliveryMinutes: true },
          }))?.defaultEstimatedDeliveryMinutes ??
          40
        const elapsedMinutes = Math.max(
          0,
          Math.floor((Date.now() - order.createdAt.getTime()) / 60000)
        )
        const slaDelayMinutes = Math.max(0, elapsedMinutes - estimate)

        const store = mapTenantStorePayload(order.tenant)

        return {
          id: order.id,
          tenantId: order.tenantId,
          tenantName: store.name,
          storeAddress: store.storeAddress,
          storeLatitude: store.storeLatitude,
          storeLongitude: store.storeLongitude,
          orderNumber: order.orderNumber,
          customerName: order.customerName || 'Cliente',
          customerPhone: order.customerPhone || null,
          deliveryAddress: order.deliveryAddress || 'Endereço não informado',
          deliveryLatitude: order.deliveryLatitude ?? null,
          deliveryLongitude: order.deliveryLongitude ?? null,
          subtotal: order.subtotal,
          deliveryFee: order.deliveryFee,
          discount: order.discount,
          total: order.total,
          customerNotes: order.notes ?? null,
          paymentMethod: order.paymentMethod,
          orderType: order.type,
          status: order.status,
          createdAt: order.createdAt.toISOString(),
          deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
          attemptsCount,
          etaMinutes,
          slaDelayMinutes,
          items: order.items.map((it) => ({
            id: it.id,
            productName: it.product.name,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            totalPrice: it.totalPrice,
            notes: it.notes ?? null,
            variants: it.variants.map((v) => ({ name: v.name, price: v.price })),
            extras: it.extras.map((e) => ({ name: e.name, price: e.price })),
          })),
        }
      })
    )

    return NextResponse.json({
      orders: enriched,
    })
  } catch (error) {
    logError('driver_orders_list_error', error)
    void errorTracker.captureException(error as Error, { scope: 'driver-orders' })
    return NextResponse.json({ error: 'Erro ao carregar entregas.' }, { status: 500 })
  }
}

