import { NextRequest, NextResponse } from 'next/server'
import { MesaReservationStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  forbidUnlessTenant,
  requirePresencialEnabled,
} from '@/lib/presencial/presencial-api-access'

const ACTIVE: MesaReservationStatus[] = ['PENDING', 'CONFIRMED', 'SEATED']

function parseScheduledAt(dateStr: unknown, timeStr: unknown): Date | null {
  if (typeof dateStr !== 'string' || !dateStr.trim()) return null
  const time = typeof timeStr === 'string' && timeStr.trim() ? timeStr.trim() : '19:00'
  const iso = `${dateStr.trim()}T${time}:00`
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response

    const { searchParams } = request.nextUrl
    const fromParam = searchParams.get('from')
    const toParam = searchParams.get('to')
    const statusParam = searchParams.get('status')

    const now = new Date()
    const from = fromParam ? new Date(fromParam) : new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const to = toParam
      ? new Date(toParam)
      : new Date(from.getTime() + 14 * 24 * 60 * 60 * 1000)

    const statusFilter =
      statusParam && Object.values(MesaReservationStatus).includes(statusParam as MesaReservationStatus)
        ? (statusParam as MesaReservationStatus)
        : undefined

    const reservas = await prisma.mesaReservation.findMany({
      where: {
        tenantId: gate.access.tenantId,
        scheduledAt: { gte: from, lte: to },
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      orderBy: { scheduledAt: 'asc' },
      take: 500,
      include: {
        mesa: { select: { id: true, name: true, zone: true } },
      },
    })

    return NextResponse.json({
      reservas: reservas.map((r) => ({
        ...r,
        scheduledAt: r.scheduledAt.toISOString(),
        seatedAt: r.seatedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    })
  } catch (error) {
    console.error('[reservas GET]', error)
    return NextResponse.json({ error: 'Erro ao listar reservas' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const gate = await requirePresencialEnabled(request)
    if (!gate.ok) return gate.response
    const denied = forbidUnlessTenant(gate.access)
    if (denied) return denied

    const body = await request.json().catch(() => ({}))
    const guestName = typeof body.guestName === 'string' ? body.guestName.trim().slice(0, 120) : ''
    const guestPhone =
      typeof body.guestPhone === 'string' ? body.guestPhone.trim().slice(0, 30) || null : null
    const partySize =
      typeof body.partySize === 'number' && body.partySize >= 1 && body.partySize <= 99
        ? Math.floor(body.partySize)
        : 2
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null
    const mesaId =
      typeof body.mesaId === 'string' && body.mesaId.trim() ? body.mesaId.trim() : null
    const status =
      body.status === 'PENDING' ? MesaReservationStatus.PENDING : MesaReservationStatus.CONFIRMED

    const scheduledAt = parseScheduledAt(body.date, body.time)
    if (!guestName) {
      return NextResponse.json({ error: 'Nome do cliente é obrigatório' }, { status: 400 })
    }
    if (!scheduledAt) {
      return NextResponse.json({ error: 'Data/horário inválidos' }, { status: 400 })
    }

    if (mesaId) {
      const mesa = await prisma.mesa.findFirst({
        where: { id: mesaId, tenantId: gate.access.tenantId },
      })
      if (!mesa) {
        return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 400 })
      }

      const conflict = await prisma.mesaReservation.findFirst({
        where: {
          tenantId: gate.access.tenantId,
          mesaId,
          status: { in: ACTIVE },
          scheduledAt: {
            gte: new Date(scheduledAt.getTime() - 2 * 60 * 60 * 1000),
            lte: new Date(scheduledAt.getTime() + 2 * 60 * 60 * 1000),
          },
        },
      })
      if (conflict) {
        return NextResponse.json(
          { error: 'Já existe reserva ativa nesta mesa próximo deste horário' },
          { status: 409 }
        )
      }
    }

    const reserva = await prisma.mesaReservation.create({
      data: {
        tenantId: gate.access.tenantId,
        mesaId,
        guestName,
        guestPhone,
        partySize,
        scheduledAt,
        notes,
        status,
      },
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
    console.error('[reservas POST]', error)
    return NextResponse.json({ error: 'Erro ao criar reserva' }, { status: 500 })
  }
}
