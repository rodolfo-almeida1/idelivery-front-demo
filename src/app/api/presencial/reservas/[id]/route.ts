import { NextRequest, NextResponse } from 'next/server'
import { MesaReservationStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

const ACTIVE: MesaReservationStatus[] = ['PENDING', 'CONFIRMED', 'SEATED']

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const { id } = await params
    const existing = await prisma.mesaReservation.findFirst({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Reserva não encontrada' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const data: {
      guestName?: string
      guestPhone?: string | null
      partySize?: number
      notes?: string | null
      mesaId?: string | null
      status?: MesaReservationStatus
      scheduledAt?: Date
      seatedAt?: Date | null
    } = {}

    if (typeof body.guestName === 'string' && body.guestName.trim()) {
      data.guestName = body.guestName.trim().slice(0, 120)
    }
    if (body.guestPhone !== undefined) {
      data.guestPhone =
        typeof body.guestPhone === 'string' ? body.guestPhone.trim().slice(0, 30) || null : null
    }
    if (typeof body.partySize === 'number') {
      data.partySize = Math.max(1, Math.min(99, Math.floor(body.partySize)))
    }
    if (body.notes !== undefined) {
      data.notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null
    }
    if (body.mesaId !== undefined) {
      data.mesaId = typeof body.mesaId === 'string' && body.mesaId.trim() ? body.mesaId.trim() : null
    }
    if (
      typeof body.status === 'string' &&
      Object.values(MesaReservationStatus).includes(body.status as MesaReservationStatus)
    ) {
      data.status = body.status as MesaReservationStatus
      if (data.status === 'SEATED' && !existing.seatedAt) {
        data.seatedAt = new Date()
      }
      if (data.status === 'CANCELLED' || data.status === 'NO_SHOW') {
        data.seatedAt = null
      }
    }
    if (body.date && typeof body.date === 'string') {
      const time = typeof body.time === 'string' ? body.time : '19:00'
      const d = new Date(`${body.date}T${time}:00`)
      if (!Number.isNaN(d.getTime())) data.scheduledAt = d
    }

    const mesaId = data.mesaId !== undefined ? data.mesaId : existing.mesaId
    const scheduledAt = data.scheduledAt ?? existing.scheduledAt
    if (mesaId && (data.mesaId !== undefined || data.scheduledAt)) {
      const conflict = await prisma.mesaReservation.findFirst({
        where: {
          tenantId: gate.access.tenantId,
          mesaId,
          id: { not: id },
          status: { in: ACTIVE },
          scheduledAt: {
            gte: new Date(scheduledAt.getTime() - 2 * 60 * 60 * 1000),
            lte: new Date(scheduledAt.getTime() + 2 * 60 * 60 * 1000),
          },
        },
      })
      if (conflict) {
        return NextResponse.json(
          { error: 'Conflito com outra reserva nesta mesa' },
          { status: 409 }
        )
      }
    }

    const reserva = await prisma.mesaReservation.update({
      where: { id },
      data,
      include: { mesa: { select: { id: true, name: true, zone: true } } },
    })

    return NextResponse.json({
      reserva: {
        ...reserva,
        scheduledAt: reserva.scheduledAt.toISOString(),
        seatedAt: reserva.seatedAt?.toISOString() ?? null,
        createdAt: reserva.createdAt.toISOString(),
        updatedAt: reserva.updatedAt.toISOString(),
      },
    })
  } catch (error) {
    console.error('[reservas PATCH]', error)
    return NextResponse.json({ error: 'Erro ao atualizar reserva' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const { id } = await params
    const deleted = await prisma.mesaReservation.deleteMany({
      where: { id, tenantId: gate.access.tenantId },
    })
    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Reserva não encontrada' }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[reservas DELETE]', error)
    return NextResponse.json({ error: 'Erro ao excluir reserva' }, { status: 500 })
  }
}
