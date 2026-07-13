import { NextRequest, NextResponse } from 'next/server'
import { CouponStatus } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

/** Cupons ativos para seletor de links/QR no painel. */
export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const now = new Date()
    const coupons = await prisma.coupon.findMany({
      where: {
        tenantId,
        status: CouponStatus.ACTIVE,
        OR: [{ validUntil: null }, { validUntil: { gte: now } }],
      },
      select: { id: true, code: true, description: true },
      orderBy: { code: 'asc' },
      take: 100,
    })

    return NextResponse.json({ coupons })
  } catch (error) {
    console.error('[GET /api/tenant/coupons/active]', error)
    return NextResponse.json({ error: 'Erro ao carregar cupons' }, { status: 500 })
  }
}
