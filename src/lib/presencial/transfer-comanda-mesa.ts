import type { Prisma } from '@prisma/client'
import { mergeComandas } from '@/lib/presencial/merge-comandas'

/**
 * Transfere comanda aberta de uma mesa para outra.
 * Se a mesa destino já tiver comanda, faz merge (quando mergeIfOccupied).
 */
export async function transferComandaToMesa(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string
    comandaId: string
    targetMesaId: string
    mergeIfOccupied?: boolean
  }
) {
  const source = await tx.comanda.findFirst({
    where: { id: input.comandaId, tenantId: input.tenantId, status: 'OPEN' },
    select: { id: true, mesaId: true },
  })
  if (!source) throw new Error('COMANDA_NOT_FOUND')
  if (!source.mesaId) throw new Error('NOT_MESA_COMANDA')

  const targetMesa = await tx.mesa.findFirst({
    where: { id: input.targetMesaId, tenantId: input.tenantId },
    select: { id: true, status: true },
  })
  if (!targetMesa) throw new Error('MESA_NOT_FOUND')
  if (source.mesaId === targetMesa.id) throw new Error('SAME_MESA')

  const targetOpen = await tx.comanda.findFirst({
    where: { tenantId: input.tenantId, mesaId: targetMesa.id, status: 'OPEN' },
    select: { id: true },
  })

  if (targetOpen) {
    if (!input.mergeIfOccupied) throw new Error('TARGET_OCCUPIED')
    await mergeComandas(tx, {
      tenantId: input.tenantId,
      targetComandaId: targetOpen.id,
      sourceComandaId: source.id,
    })
    return { comandaId: targetOpen.id, merged: true, mesaId: targetMesa.id }
  }

  await tx.comanda.update({
    where: { id: source.id },
    data: { mesaId: targetMesa.id, updatedAt: new Date() },
  })

  await tx.mesa.updateMany({
    where: { id: source.mesaId, tenantId: input.tenantId },
    data: { status: 'FREE' },
  })
  await tx.mesa.update({
    where: { id: targetMesa.id },
    data: { status: 'OCCUPIED' },
  })

  return { comandaId: source.id, merged: false, mesaId: targetMesa.id }
}
