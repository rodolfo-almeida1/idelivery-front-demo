import type { Prisma, PrismaClient } from '@prisma/client'
import { roundMoney } from '@/lib/cash-register/payment-details'

type Db = PrismaClient | Prisma.TransactionClient

export async function getOpenCashShift(db: Db, tenantId: string) {
  return db.cashShift.findFirst({
    where: { tenantId, status: 'OPEN' },
    orderBy: { openedAt: 'desc' },
    include: {
      movements: { orderBy: { createdAt: 'asc' } },
    },
  })
}

export async function requireOpenCashShift(db: Db, tenantId: string) {
  const shift = await getOpenCashShift(db, tenantId)
  if (!shift) throw new Error('NO_OPEN_CASH_SHIFT')
  return shift
}

export function parseOpeningCash(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || n < 0) return 0
  return roundMoney(n)
}
