import type { DriverSession } from '@/lib/driver-app/auth'
import { driverIdsForPoolAccount, resolveDriverContext } from '@/lib/driver-app/session'
import { prisma } from '@/lib/prisma/client'

export async function findOrderForDriverSession(session: DriverSession, orderId: string) {
  const ctx = await resolveDriverContext(session)
  if (!ctx) return null

  if (ctx.mode === 'pool') {
    const ids = await driverIdsForPoolAccount(ctx.account.phone)
    return prisma.order.findFirst({
      where: { id: orderId, deliveryDriverId: { in: ids } },
    })
  }

  return prisma.order.findFirst({
    where: {
      id: orderId,
      tenantId: ctx.tenantId,
      deliveryDriverId: ctx.driverId,
    },
  })
}

export function driverChangedBy(session: DriverSession): string {
  return session.mode === 'pool' ? session.driverAccountId : session.driverId
}

export async function getDriverSessionScope(session: DriverSession) {
  const ctx = await resolveDriverContext(session)
  if (!ctx) return null
  if (ctx.mode === 'pool') {
    return {
      mode: 'pool' as const,
      driverAccountId: ctx.driverAccountId,
      driverIds: await driverIdsForPoolAccount(ctx.account.phone),
      phone: ctx.account.phone,
    }
  }
  return {
    mode: 'store' as const,
    driverId: ctx.driverId,
    tenantId: ctx.tenantId,
    driverIds: [ctx.driverId],
  }
}
