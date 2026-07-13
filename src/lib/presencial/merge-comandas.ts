import type { Prisma } from '@prisma/client'

async function recalcComanda(tx: Prisma.TransactionClient, comandaId: string) {
  const comanda = await tx.comanda.findUnique({
    where: { id: comandaId },
    select: { discount: true, items: { select: { totalPrice: true } } },
  })
  if (!comanda) throw new Error('COMANDA_NOT_FOUND')
  const subtotal = comanda.items.reduce((s, i) => s + i.totalPrice, 0)
  const total = Math.max(0, subtotal - comanda.discount)
  await tx.comanda.update({
    where: { id: comandaId },
    data: { subtotal, total, updatedAt: new Date() },
  })
  return { subtotal, total }
}

/**
 * Move todos os itens da comanda origem para a destino e fecha a origem.
 */
export async function mergeComandas(
  tx: Prisma.TransactionClient,
  input: { tenantId: string; targetComandaId: string; sourceComandaId: string }
) {
  if (input.targetComandaId === input.sourceComandaId) {
    throw new Error('SAME_COMANDA')
  }

  const [target, source] = await Promise.all([
    tx.comanda.findFirst({
      where: { id: input.targetComandaId, tenantId: input.tenantId, status: 'OPEN' },
      select: { id: true, mesaId: true },
    }),
    tx.comanda.findFirst({
      where: { id: input.sourceComandaId, tenantId: input.tenantId, status: 'OPEN' },
      select: { id: true, mesaId: true },
    }),
  ])

  if (!target || !source) throw new Error('COMANDA_NOT_FOUND')

  await tx.comandaItem.updateMany({
    where: { comandaId: source.id },
    data: { comandaId: target.id },
  })

  await recalcComanda(tx, target.id)

  await tx.comanda.update({
    where: { id: source.id },
    data: {
      status: 'CLOSED',
      closedAt: new Date(),
      subtotal: 0,
      total: 0,
      updatedAt: new Date(),
    },
  })

  if (source.mesaId) {
    await tx.mesa.updateMany({
      where: { id: source.mesaId, tenantId: input.tenantId },
      data: { status: 'FREE' },
    })
  }

  return { targetComandaId: target.id, mergedFrom: source.id }
}
