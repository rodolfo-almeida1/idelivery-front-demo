import type { DriverSession } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'

export type ResolvedDriverContext =
  | {
      mode: 'store'
      driverId: string
      tenantId: string
      driver: {
        id: string
        name: string
        phone: string
        status: string
        tenantId: string
        pushToken: string | null
      }
    }
  | {
      mode: 'pool'
      driverAccountId: string
      account: {
        id: string
        name: string
        phone: string
        status: string
        isPoolApproved: boolean
        pushToken: string | null
      }
    }

export async function resolveDriverContext(
  session: DriverSession
): Promise<ResolvedDriverContext | null> {
  if (session.mode === 'pool' && session.driverAccountId) {
    const account = await prisma.driverAccount.findFirst({
      where: { id: session.driverAccountId, isPoolApproved: true },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        isPoolApproved: true,
        pushToken: true,
      },
    })
    if (!account) return null
    return { mode: 'pool', driverAccountId: account.id, account }
  }

  if (session.mode === 'store' && session.driverId && session.tenantId) {
    const driver = await prisma.deliveryDriver.findFirst({
      where: {
        id: session.driverId,
        tenantId: session.tenantId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        tenantId: true,
        pushToken: true,
      },
    })
    if (!driver) return null
    return {
      mode: 'store',
      driverId: driver.id,
      tenantId: driver.tenantId,
      driver,
    }
  }

  return null
}

/** IDs de DeliveryDriver ligados ao mesmo telefone (pool aceita em várias lojas). */
export async function driverIdsForPoolAccount(phone: string): Promise<string[]> {
  const rows = await prisma.deliveryDriver.findMany({
    where: { phone, isActive: true },
    select: { id: true },
  })
  return rows.map((r) => r.id)
}
