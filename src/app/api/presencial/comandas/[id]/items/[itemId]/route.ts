import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { recalcComandaTotals } from '@/lib/presencial/recalc-comanda-totals'

function normalizeQuantity(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > 99) return null
  return value
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId, itemId } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (comanda.status === 'CLOSED') {
      return NextResponse.json({ error: 'Comanda fechada' }, { status: 400 })
    }

    const item = await prisma.comandaItem.findFirst({
      where: {
        id: itemId,
        comandaId,
        ...(gate.access.kind === 'waiter' ? { addedByWaiterId: gate.access.waiterId } : {}),
      },
    })
    if (!item) {
      return NextResponse.json({ error: 'Item não encontrado' }, { status: 404 })
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.comandaItem.delete({ where: { id: itemId } })
      const totals = await recalcComandaTotals(tx, comandaId)
      return { subtotal: totals.subtotal, discount: comanda.discount, total: totals.total }
    })

    return NextResponse.json({ ok: true, comanda: updated })
  } catch (error) {
    console.error('Error removing comanda item:', error)
    return NextResponse.json({ error: 'Erro ao remover item' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id: comandaId, itemId } = await params
    const comanda = await prisma.comanda.findFirst({
      where: { id: comandaId, tenantId: gate.access.tenantId },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }
    if (comanda.status === 'CLOSED') {
      return NextResponse.json({ error: 'Comanda fechada' }, { status: 400 })
    }

    const item = await prisma.comandaItem.findFirst({
      where: {
        id: itemId,
        comandaId,
        ...(gate.access.kind === 'waiter' ? { addedByWaiterId: gate.access.waiterId } : {}),
      },
      include: { product: { select: { price: true } } },
    })
    if (!item) {
      return NextResponse.json({ error: 'Item não encontrado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const { quantity } = body
    const normalizedQuantity = normalizeQuantity(quantity)
    if (normalizedQuantity == null) {
      return NextResponse.json({ error: 'quantity deve ser um inteiro entre 1 e 99' }, { status: 400 })
    }

    const unitPrice = item.unitPrice
    const totalPrice = Math.round(unitPrice * normalizedQuantity * 100) / 100

    const result = await prisma.$transaction(async (tx) => {
      const updatedItem = await tx.comandaItem.update({
        where: { id: itemId },
        data: { quantity: normalizedQuantity, totalPrice },
        include: {
          product: { select: { id: true, name: true, image: true } },
        },
      })
      const totals = await recalcComandaTotals(tx, comandaId)
      return {
        item: updatedItem,
        comanda: { subtotal: totals.subtotal, discount: comanda.discount, total: totals.total },
      }
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error updating comanda item:', error)
    return NextResponse.json({ error: 'Erro ao atualizar item' }, { status: 500 })
  }
}
