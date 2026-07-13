import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { getOpenCashShift } from '@/lib/cash-register/open-shift'
import { buildCashShiftSummary } from '@/lib/cash-register/shift-summary'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const [openShift, openComandasCount] = await Promise.all([
      getOpenCashShift(prisma, tenantId),
      prisma.comanda.count({ where: { tenantId, status: 'OPEN' } }),
    ])

    if (!openShift) {
      return NextResponse.json({ openShift: null, summary: null, openComandasCount })
    }

    const summary = await buildCashShiftSummary(prisma, openShift.id)
    return NextResponse.json({
      openComandasCount,
      openShift: {
        id: openShift.id,
        status: openShift.status,
        openedAt: openShift.openedAt.toISOString(),
        openingCash: openShift.openingCash,
        openedByName: openShift.openedByName,
        movements: openShift.movements.map((m) => ({
          id: m.id,
          type: m.type,
          amount: m.amount,
          notes: m.notes,
          createdAt: m.createdAt.toISOString(),
          createdByName: m.createdByName,
        })),
      },
      summary,
    })
  } catch (e) {
    console.error('[GET /api/cash-register/shift]', e)
    return NextResponse.json({ error: 'Erro ao carregar caixa' }, { status: 500 })
  }
}
