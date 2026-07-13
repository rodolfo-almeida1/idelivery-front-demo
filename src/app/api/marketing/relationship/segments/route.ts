import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

function daysSince(date: Date, now: Date): number {
  const diff = now.getTime() - date.getTime()
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const grouped = await prisma.order.groupBy({
      by: ['customerPhone'],
      where: {
        tenantId,
        status: { not: 'CANCELLED' },
        customerPhone: { not: null },
      },
      _max: { createdAt: true },
    })

    const now = new Date()
    let inactive7 = 0
    let inactive15 = 0
    let inactive30 = 0
    let active30 = 0

    for (const customer of grouped) {
      if (!customer.customerPhone || !customer._max.createdAt) continue
      const days = daysSince(customer._max.createdAt, now)
      if (days >= 30) inactive30 += 1
      else if (days >= 15) inactive15 += 1
      else if (days >= 7) inactive7 += 1
      else active30 += 1
    }

    return NextResponse.json({
      inactive7,
      inactive15,
      inactive30,
      active30,
      totalCustomers: grouped.length,
    })
  } catch (error) {
    console.error('[marketing/relationship/segments] error:', error)
    return NextResponse.json({ error: 'Erro ao buscar segmentos de relacionamento' }, { status: 500 })
  }
}

