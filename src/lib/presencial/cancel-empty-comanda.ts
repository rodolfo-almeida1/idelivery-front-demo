import type { Prisma } from '@prisma/client'
import { closePresencialKitchenOrdersForComanda } from '@/lib/presencial/presencial-kitchen-order'

/** Comanda aberta sem itens — pode cancelar (liberar mesa/balcão sem pagamento). */
export function isComandaEmptyForCancel(comanda: {
  status: string
  items?: { length: number } | unknown[]
}): boolean {
  if (comanda.status !== 'OPEN') return false
  const count = Array.isArray(comanda.items) ? comanda.items.length : 0
  return count === 0
}

/**
 * Encerra comanda vazia: status CLOSED com totais zerados, sem caixa nem pedido espelho.
 * Libera a mesa se não houver outra comanda aberta.
 */
export async function cancelEmptyPresencialComanda(
  tx: Prisma.TransactionClient,
  tenantId: string,
  comandaId: string
): Promise<{ mesaId: string | null; closedAt: Date }> {
  const fresh = await tx.comanda.findFirst({
    where: { id: comandaId, tenantId, status: 'OPEN' },
    select: {
      id: true,
      mesaId: true,
      _count: { select: { items: true } },
    },
  })
  if (!fresh) throw new Error('COMANDA_NOT_OPEN')
  if (fresh._count.items > 0) throw new Error('COMANDA_NOT_EMPTY')

  const closedAt = new Date()
  const closeResult = await tx.comanda.updateMany({
    where: { id: comandaId, tenantId, status: 'OPEN' },
    data: {
      status: 'CLOSED',
      subtotal: 0,
      discount: 0,
      total: 0,
      closedAt,
      billRequestedAt: null,
      paymentMethod: null,
      paymentMethodDetails: null,
      cashShiftId: null,
    },
  })
  if (closeResult.count !== 1) throw new Error('COMANDA_NOT_OPEN')

  await closePresencialKitchenOrdersForComanda(tx, tenantId, comandaId)

  if (fresh.mesaId) {
    const remainingOpen = await tx.comanda.count({
      where: { tenantId, mesaId: fresh.mesaId, status: 'OPEN' },
    })
    if (remainingOpen === 0) {
      await tx.mesa.updateMany({
        where: { id: fresh.mesaId, tenantId },
        data: { status: 'FREE' },
      })
    }
  }

  return { mesaId: fresh.mesaId, closedAt }
}
