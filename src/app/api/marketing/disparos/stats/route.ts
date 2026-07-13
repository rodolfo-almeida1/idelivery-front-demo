import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import {
  getCustomerBaseStats,
  getScheduledDisparoStats,
  getSmartDisparoStats,
} from '@/lib/marketing/disparos-stats'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const type = request.nextUrl.searchParams.get('type') || 'smart'
    const fromParam = request.nextUrl.searchParams.get('from')
    const toParam = request.nextUrl.searchParams.get('to')
    const to = toParam ? new Date(toParam) : new Date()
    const from = fromParam ? new Date(fromParam) : new Date(to.getTime() - 30 * 86400000)

    if (type === 'customers') {
      const data = await getCustomerBaseStats(tenantId)
      return NextResponse.json(data)
    }

    if (type === 'scheduled') {
      const data = await getScheduledDisparoStats(tenantId, from, to)
      const reachableContacts = await import('@/lib/prisma/client').then(({ prisma }) =>
        prisma.whatsAppConversation.count({ where: { tenantId } })
      )
      return NextResponse.json({ ...data, reachableContacts })
    }

    const data = await getSmartDisparoStats(tenantId, from, to)
    const reachableContacts = await import('@/lib/prisma/client').then(({ prisma }) =>
      prisma.whatsAppConversation.count({ where: { tenantId } })
    )
    return NextResponse.json({ ...data, reachableContacts })
  } catch (e) {
    console.error('[GET disparos/stats]', e)
    return NextResponse.json({ error: 'Erro ao carregar estatísticas' }, { status: 500 })
  }
}
