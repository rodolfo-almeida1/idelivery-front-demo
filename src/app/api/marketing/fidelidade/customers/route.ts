import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { getCashbackBalanceByPhone } from '@/lib/cashback/customer-cashback'
import { getLoyaltyCardStatusByPhone } from '@/lib/loyalty/customer-loyalty-card'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const program = request.nextUrl.searchParams.get('program') || 'cashback'
    const search = (request.nextUrl.searchParams.get('search') || '').trim()

    if (program === 'points') {
      const events = await prisma.customerLoyaltyCardEvent.groupBy({
        by: ['phone'],
        where: { tenantId },
        _sum: { stamps: true },
      })
      const rows = await Promise.all(
        events
          .filter((e) => (e._sum.stamps ?? 0) > 0)
          .slice(0, 100)
          .map(async (e) => {
            const status = await getLoyaltyCardStatusByPhone(tenantId, e.phone)
            const mem = await prisma.whatsAppCustomerMemory.findFirst({
              where: { tenantId, phone: e.phone },
              select: { pushName: true },
            })
            return {
              phone: e.phone,
              name: mem?.pushName || 'Cliente',
              balance: status?.stamps ?? Math.max(0, e._sum.stamps ?? 0),
              rewardsAvailable: status?.completedRewards ?? 0,
              unit: 'carimbos',
            }
          })
      )
      const filtered = search
        ? rows.filter(
            (r) =>
              r.name.toLowerCase().includes(search.toLowerCase()) || r.phone.includes(search)
          )
        : rows
      return NextResponse.json({ customers: filtered })
    }

    const grouped = await prisma.customerCashbackTransaction.groupBy({
      by: ['phone'],
      where: { tenantId },
    })

    const customers = await Promise.all(
      grouped.map(async (g) => {
        const balance = await getCashbackBalanceByPhone(tenantId, g.phone)
        const mem = await prisma.whatsAppCustomerMemory.findFirst({
          where: { tenantId, phone: g.phone },
          select: { pushName: true },
        })
        return {
          phone: g.phone,
          name: mem?.pushName || 'Cliente',
          balance,
          unit: 'cashback',
        }
      })
    )

    const withBalance = customers.filter((c) => c.balance > 0)
    const filtered = search
      ? withBalance.filter(
          (c) =>
            c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search)
        )
      : withBalance

    return NextResponse.json({ customers: filtered.sort((a, b) => b.balance - a.balance) })
  } catch (e) {
    console.error('[GET fidelidade/customers]', e)
    return NextResponse.json({ error: 'Erro ao listar clientes' }, { status: 500 })
  }
}
