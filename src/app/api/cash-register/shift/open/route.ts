import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { parseOpeningCash } from '@/lib/cash-register/open-shift'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const existing = await prisma.cashShift.findFirst({
      where: { tenantId, status: 'OPEN' },
      select: { id: true },
    })
    if (existing) {
      return NextResponse.json(
        { error: 'Já existe um caixa aberto. Feche o turno atual antes de abrir outro.' },
        { status: 400 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const openingCash = parseOpeningCash(body.openingCash)
    const openedByName =
      typeof session.user.name === 'string' && session.user.name.trim()
        ? session.user.name.trim()
        : session.user.email ?? null

    const shift = await prisma.cashShift.create({
      data: {
        tenantId,
        openingCash,
        openedByName,
      },
    })

    return NextResponse.json({
      shift: {
        id: shift.id,
        status: shift.status,
        openedAt: shift.openedAt.toISOString(),
        openingCash: shift.openingCash,
        openedByName: shift.openedByName,
      },
    })
  } catch (e) {
    console.error('[POST /api/cash-register/shift/open]', e)
    return NextResponse.json({ error: 'Erro ao abrir caixa' }, { status: 500 })
  }
}
