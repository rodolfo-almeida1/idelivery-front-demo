import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000)
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session || session.user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const [activeDrivers, onlineDrivers, driversWithPushToken, stalePushTokens, outForDelivery, deliveredToday] =
      await Promise.all([
        prisma.deliveryDriver.count({ where: { isActive: true } }),
        prisma.deliveryDriver.count({
          where: { isActive: true, status: { in: ['available', 'delivering'] } },
        }),
        prisma.deliveryDriver.count({
          where: { isActive: true, pushToken: { not: null } },
        }),
        prisma.deliveryDriver.count({
          where: {
            isActive: true,
            pushToken: { not: null },
            OR: [{ pushTokenUpdatedAt: null }, { pushTokenUpdatedAt: { lt: minutesAgo(60 * 24 * 14) } }],
          },
        }),
        prisma.order.count({
          where: { status: 'OUT_FOR_DELIVERY' },
        }),
        prisma.order.count({
          where: { status: 'DELIVERED', deliveredAt: { gte: minutesAgo(60 * 24) } },
        }),
      ])

    const pushCoverage = activeDrivers > 0 ? Number(((driversWithPushToken / activeDrivers) * 100).toFixed(1)) : 0

    return NextResponse.json({
      drivers: {
        active: activeDrivers,
        online: onlineDrivers,
        withPushToken: driversWithPushToken,
        stalePushTokens,
        pushCoveragePercent: pushCoverage,
      },
      operations: {
        outForDelivery,
        deliveredLast24h: deliveredToday,
      },
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('[admin/usage/driver-ops]', error)
    return NextResponse.json({ error: 'Erro ao gerar métricas de operação do entregador.' }, { status: 500 })
  }
}
