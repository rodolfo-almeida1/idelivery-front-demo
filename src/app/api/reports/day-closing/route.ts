import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { buildDayClosingPayload } from '@/lib/reports/build-day-closing'
import { brazilTodayYmd } from '@/lib/utils/brazil-time'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const dateParam = request.nextUrl.searchParams.get('date')?.trim()
    const dateYmd = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : brazilTodayYmd()

    try {
      const payload = await buildDayClosingPayload(prisma, tenantId, dateYmd)
      return NextResponse.json(payload)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro ao montar fechamento'
      return NextResponse.json({ error: msg }, { status: 400 })
    }
  } catch (e) {
    console.error('[GET /api/reports/day-closing]', e)
    return NextResponse.json({ error: 'Erro ao carregar fechamento do dia' }, { status: 500 })
  }
}
