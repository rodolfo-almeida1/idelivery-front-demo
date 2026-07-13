import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { allocateNextComandaDisplayNumber } from '@/lib/presencial/comanda-display-number'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

/** Marca reserva como SEATED e abre comanda na mesa (se houver mesa). */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const openComanda = body.openComanda !== false

    const result = await prisma.$transaction(
      async (tx) => {
        const reserva = await tx.mesaReservation.findFirst({
          where: { id, tenantId: gate.access.tenantId },
        })
        if (!reserva) throw new Error('NOT_FOUND')
        if (reserva.status === 'CANCELLED' || reserva.status === 'NO_SHOW') {
          throw new Error('INVALID_STATUS')
        }

        await tx.mesaReservation.update({
          where: { id },
          data: { status: 'SEATED', seatedAt: new Date() },
        })

        let comandaId: string | null = null
        if (openComanda && reserva.mesaId) {
          const existing = await tx.comanda.findFirst({
            where: { tenantId: gate.access.tenantId, mesaId: reserva.mesaId, status: 'OPEN' },
            select: { id: true },
          })
          if (existing) {
            comandaId = existing.id
          } else {
            const displayNumber = await allocateNextComandaDisplayNumber(
              tx,
              gate.access.tenantId
            )
            const created = await tx.comanda.create({
              data: {
                tenantId: gate.access.tenantId,
                mesaId: reserva.mesaId,
                guestCount: reserva.partySize,
                displayNumber,
              },
            })
            comandaId = created.id
            await tx.mesa.update({
              where: { id: reserva.mesaId },
              data: { status: 'OCCUPIED' },
            })
          }
        }

        return { reserva, comandaId }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )

    return NextResponse.json({
      ok: true,
      comandaId: result.comandaId,
      mesaId: result.reserva.mesaId,
    })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'NOT_FOUND') {
        return NextResponse.json({ error: 'Reserva não encontrada' }, { status: 404 })
      }
      if (error.message === 'INVALID_STATUS') {
        return NextResponse.json({ error: 'Reserva cancelada' }, { status: 400 })
      }
    }
    console.error('[reservas/seat POST]', error)
    return NextResponse.json({ error: 'Erro ao registrar chegada' }, { status: 500 })
  }
}
