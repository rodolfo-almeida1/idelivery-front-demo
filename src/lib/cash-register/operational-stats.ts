import type { PrismaClient } from '@prisma/client'
import { OrderStatus, OrderType } from '@prisma/client'
import { brazilCalendarStartUtc } from '@/lib/utils/brazil-time'
import { getOpenCashShift } from '@/lib/cash-register/open-shift'
import { buildCashShiftSummary } from '@/lib/cash-register/shift-summary'

const LONG_OPEN_MINUTES = 120

export type OperationalDashboardData = {
  cashShiftOpen: boolean
  cashShiftId: string | null
  cashShiftOpenedAt: string | null
  cashExpectedPreview: number | null
  presencialEnabled: boolean
  pendingOrders: number
  preparingOrders: number
  readyOrders: number
  todayRevenueDelivery: number
  todayRevenuePresencial: number
  todayOrdersCount: number
  openComandasCount: number
  openComandasTotal: number
  mesasOcupadas: number
  mesasTotal: number
  longOpenComandas: Array<{ id: string; mesaName: string; minutesOpen: number; total: number }>
}

export async function getOperationalDashboardData(
  prisma: PrismaClient,
  tenantId: string
): Promise<OperationalDashboardData> {
  const todayStart = brazilCalendarStartUtc(0)
  const longOpenSince = new Date(Date.now() - LONG_OPEN_MINUTES * 60 * 1000)

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { presencialEnabled: true },
  })

  const [
    pendingOrders,
    preparingOrders,
    readyOrders,
    todayDeliveryAgg,
    todayPresencialAgg,
    todayOrdersCount,
    openShift,
    openComandasAgg,
    mesasStats,
    longOpenComandas,
  ] = await Promise.all([
    prisma.order.count({
      where: {
        tenantId,
        status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED] },
      },
    }),
    prisma.order.count({
      where: { tenantId, status: OrderStatus.PREPARING },
    }),
    prisma.order.count({
      where: {
        tenantId,
        status: { in: [OrderStatus.READY, OrderStatus.OUT_FOR_DELIVERY] },
      },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: { gte: todayStart },
        status: { not: OrderStatus.CANCELLED },
        type: { in: [OrderType.DELIVERY, OrderType.PICKUP] },
      },
      _sum: { total: true },
    }),
    prisma.order.aggregate({
      where: {
        tenantId,
        createdAt: { gte: todayStart },
        status: { not: OrderStatus.CANCELLED },
        type: OrderType.DINE_IN,
      },
      _sum: { total: true },
    }),
    prisma.order.count({
      where: {
        tenantId,
        createdAt: { gte: todayStart },
        status: { not: OrderStatus.CANCELLED },
      },
    }),
    getOpenCashShift(prisma, tenantId),
    prisma.comanda.aggregate({
      where: { tenantId, status: 'OPEN' },
      _count: true,
      _sum: { subtotal: true },
    }),
    tenant?.presencialEnabled
      ? Promise.all([
          prisma.mesa.count({ where: { tenantId } }),
          prisma.mesa.count({ where: { tenantId, status: 'OCCUPIED' } }),
        ])
      : Promise.resolve([0, 0] as [number, number]),
    tenant?.presencialEnabled
      ? prisma.comanda.findMany({
          where: {
            tenantId,
            status: 'OPEN',
            createdAt: { lte: longOpenSince },
          },
          include: { mesa: { select: { name: true } } },
          take: 8,
          orderBy: { createdAt: 'asc' },
        })
      : Promise.resolve([]),
  ])

  let cashExpectedPreview: number | null = null
  if (openShift) {
    const summary = await buildCashShiftSummary(prisma, openShift.id)
    cashExpectedPreview = summary.expectedCash
  }

  const now = Date.now()
  const longOpen = longOpenComandas.map((c) => ({
    id: c.id,
    mesaName: c.mesa?.name ?? 'Balcão',
    minutesOpen: Math.max(1, Math.round((now - c.createdAt.getTime()) / 60000)),
    total: c.subtotal,
  }))

  return {
    cashShiftOpen: !!openShift,
    cashShiftId: openShift?.id ?? null,
    cashShiftOpenedAt: openShift?.openedAt.toISOString() ?? null,
    cashExpectedPreview,
    presencialEnabled: tenant?.presencialEnabled ?? false,
    pendingOrders,
    preparingOrders,
    readyOrders,
    todayRevenueDelivery: todayDeliveryAgg._sum.total ?? 0,
    todayRevenuePresencial: todayPresencialAgg._sum.total ?? 0,
    todayOrdersCount,
    openComandasCount: openComandasAgg._count,
    openComandasTotal: openComandasAgg._sum.subtotal ?? 0,
    mesasOcupadas: mesasStats[1],
    mesasTotal: mesasStats[0],
    longOpenComandas: longOpen,
  }
}
