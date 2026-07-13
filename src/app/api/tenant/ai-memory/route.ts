import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappFullAgent')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const mem = await prisma.tenantAiMemory.findUnique({
      where: { tenantId },
      select: {
        ordersAnalyzed: true,
        behaviorSummary: true,
        lastAnalyzedAt: true,
        topItems: true,
        peakHours: true,
        peakDays: true,
      },
    })

    if (!mem) {
      return NextResponse.json({
        ordersAnalyzed: 0,
        behaviorSummary: null,
        lastAnalyzedAt: null,
        topItems: [],
      })
    }

    return NextResponse.json({
      ordersAnalyzed: mem.ordersAnalyzed,
      behaviorSummary: mem.behaviorSummary,
      lastAnalyzedAt: mem.lastAnalyzedAt?.toISOString() ?? null,
      topItems: Array.isArray(mem.topItems) ? mem.topItems : [],
    })
  } catch (e) {
    console.error('[ai-memory GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar memória' }, { status: 500 })
  }
}
