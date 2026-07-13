import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { buildCashShiftSummary } from '@/lib/cash-register/shift-summary'
import { roundMoney } from '@/lib/cash-register/payment-details'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { id: shiftId } = await params
    const shift = await prisma.cashShift.findFirst({
      where: { id: shiftId, tenantId, status: 'OPEN' },
    })
    if (!shift) {
      return NextResponse.json({ error: 'Caixa não encontrado ou já fechado' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const countedRaw = body.closingCashCounted
    const closingCashCounted =
      countedRaw === null || countedRaw === undefined || countedRaw === ''
        ? null
        : roundMoney(Number(countedRaw))

    if (
      closingCashCounted !== null &&
      (!Number.isFinite(closingCashCounted) || closingCashCounted < 0)
    ) {
      return NextResponse.json({ error: 'Valor contado inválido' }, { status: 400 })
    }

    const closingNotes =
      typeof body.closingNotes === 'string' && body.closingNotes.trim()
        ? body.closingNotes.trim().slice(0, 500)
        : null

    const summary = await buildCashShiftSummary(prisma, shiftId)
    const expectedCash = summary.expectedCash
    const cashDifference =
      closingCashCounted !== null ? roundMoney(closingCashCounted - expectedCash) : null

    const closedByName =
      typeof session.user.name === 'string' && session.user.name.trim()
        ? session.user.name.trim()
        : session.user.email ?? null

    const closed = await prisma.cashShift.update({
      where: { id: shiftId },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closedByName,
        closingCashCounted,
        closingNotes,
        expectedCash,
        cashDifference,
      },
    })

    return NextResponse.json({
      shift: {
        id: closed.id,
        status: closed.status,
        closedAt: closed.closedAt?.toISOString(),
        expectedCash: closed.expectedCash,
        closingCashCounted: closed.closingCashCounted,
        cashDifference: closed.cashDifference,
      },
      summary,
    })
  } catch (e) {
    console.error('[POST /api/cash-register/shift/.../close]', e)
    return NextResponse.json({ error: 'Erro ao fechar caixa' }, { status: 500 })
  }
}
