import type { Prisma } from '@prisma/client'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'

export async function recalcComandaTotals(tx: Prisma.TransactionClient, comandaId: string) {
  const comanda = await tx.comanda.findUnique({
    where: { id: comandaId },
    select: { discount: true, serviceFeePct: true },
  })
  if (!comanda) throw new Error('COMANDA_NOT_FOUND')

  const items = await tx.comandaItem.findMany({
    where: { comandaId },
    select: { totalPrice: true },
  })
  const subtotal = items.reduce((s, i) => s + i.totalPrice, 0)
  const { serviceFeeAmt, total } = computeComandaTotals({
    subtotal,
    discount: comanda.discount,
    serviceFeePct: comanda.serviceFeePct,
  })

  await tx.comanda.update({
    where: { id: comandaId },
    data: { subtotal, serviceFeeAmt, total },
  })

  return {
    subtotal,
    discount: comanda.discount,
    serviceFeePct: comanda.serviceFeePct,
    serviceFeeAmt,
    total,
  }
}
