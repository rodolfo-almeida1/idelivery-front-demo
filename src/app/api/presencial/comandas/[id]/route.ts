import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { normalizeServiceFeePct } from '@/lib/presencial/comanda-service-fee'
import { recalcComandaTotals } from '@/lib/presencial/recalc-comanda-totals'
import {
  comandaDetailInclude,
  loadComandaDetailForApi,
  serializeComandaForApi,
} from '@/lib/presencial/serialize-comanda-api'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id } = await params
    const comanda = await loadComandaDetailForApi(gate.access.tenantId, id)

    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }

    return NextResponse.json({ comanda })
  } catch (error) {
    console.error('Error fetching comanda:', error)
    return NextResponse.json({ error: 'Erro ao carregar comanda' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { id } = await params
    const body = await request.json().catch(() => ({}))

    const comanda = await prisma.comanda.findFirst({
      where: { id, tenantId: gate.access.tenantId, status: 'OPEN' },
      select: { id: true, mesaId: true },
    })
    if (!comanda) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }

    const data: {
      label?: string | null
      guestCount?: number | null
      serviceFeePct?: number | null
    } = {}

    if (body.label !== undefined) {
      if (comanda.mesaId) {
        return NextResponse.json({ error: 'Só comandas de balcão podem ter nome' }, { status: 400 })
      }
      data.label =
        typeof body.label === 'string' ? body.label.trim().slice(0, 80) || null : null
    }

    if (body.guestCount !== undefined) {
      const raw = body.guestCount
      if (raw === null || raw === '') {
        data.guestCount = null
      } else {
        const n = typeof raw === 'number' ? Math.floor(raw) : parseInt(String(raw), 10)
        if (!Number.isFinite(n) || n < 1 || n > 99) {
          return NextResponse.json({ error: 'Pessoas na mesa: entre 1 e 99' }, { status: 400 })
        }
        data.guestCount = n
      }
    }

    if (body.serviceFeePct !== undefined) {
      data.serviceFeePct =
        body.serviceFeePct === null || body.serviceFeePct === ''
          ? null
          : normalizeServiceFeePct(body.serviceFeePct)
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.comanda.update({ where: { id }, data })
      await recalcComandaTotals(tx, id)
      return tx.comanda.findFirst({
        where: { id },
        include: comandaDetailInclude,
      })
    })

    if (!updated) {
      return NextResponse.json({ error: 'Comanda não encontrada' }, { status: 404 })
    }

    return NextResponse.json({ comanda: serializeComandaForApi(updated) })
  } catch (error) {
    console.error('Error updating comanda:', error)
    return NextResponse.json({ error: 'Erro ao atualizar comanda' }, { status: 500 })
  }
}
