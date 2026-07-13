import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import {
  sanitizeCashbackExpirationDays,
  sanitizeCashbackMoney,
  sanitizeCashbackPercent,
} from '@/lib/cashback/customer-cashback'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        cashbackEnabled: true,
        cashbackPercent: true,
        cashbackMinOrderValue: true,
        cashbackExpiresInDays: true,
        cashbackExpiryReminderEnabled: true,
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const [earned, redeemed, adjusted, activeCustomers] = await Promise.all([
      prisma.customerCashbackTransaction.aggregate({
        where: { tenantId, type: 'EARNED' },
        _sum: { amount: true },
      }),
      prisma.customerCashbackTransaction.aggregate({
        where: { tenantId, type: { in: ['REDEEMED', 'EXPIRED'] } },
        _sum: { amount: true },
      }),
      prisma.customerCashbackTransaction.aggregate({
        where: { tenantId, type: 'ADJUSTED' },
        _sum: { amount: true },
      }),
      prisma.customerCashbackTransaction.groupBy({
        by: ['phone'],
        where: { tenantId },
        _sum: { amount: true },
        orderBy: { phone: 'asc' },
        take: 500,
      }),
    ])

    const totalBalance = activeCustomers.reduce((sum, row) => sum + Math.max(0, row._sum.amount || 0), 0)

    return NextResponse.json({
      cashbackEnabled: tenant.cashbackEnabled,
      cashbackPercent: tenant.cashbackPercent,
      cashbackMinOrderValue: tenant.cashbackMinOrderValue,
      cashbackExpiresInDays: tenant.cashbackExpiresInDays,
      cashbackExpiryReminderEnabled: tenant.cashbackExpiryReminderEnabled,
      stats: {
        totalEarned: earned._sum.amount || 0,
        totalRedeemedOrExpired: Math.abs(redeemed._sum.amount || 0),
        totalAdjusted: adjusted._sum.amount || 0,
        totalBalance: Math.round(totalBalance * 100) / 100,
        customersWithBalance: activeCustomers.filter((row) => (row._sum.amount || 0) > 0).length,
      },
    })
  } catch (error) {
    console.error('[GET /api/tenant/cashback/settings]', error)
    return NextResponse.json({ error: 'Erro ao carregar cashback.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const cashbackEnabled = typeof body.cashbackEnabled === 'boolean' ? body.cashbackEnabled : false
    const cashbackPercent = sanitizeCashbackPercent(body.cashbackPercent)
    const cashbackMinOrderValue = sanitizeCashbackMoney(body.cashbackMinOrderValue)
    const cashbackExpiresInDays = sanitizeCashbackExpirationDays(body.cashbackExpiresInDays)

    if (cashbackEnabled && cashbackPercent <= 0) {
      return NextResponse.json(
        { error: 'Informe um percentual de cashback maior que zero para ativar.' },
        { status: 400 }
      )
    }

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        cashbackEnabled,
        cashbackPercent,
        cashbackMinOrderValue,
        cashbackExpiresInDays,
        ...(typeof body.cashbackExpiryReminderEnabled === 'boolean' && {
          cashbackExpiryReminderEnabled: body.cashbackExpiryReminderEnabled,
        }),
      },
      select: {
        cashbackEnabled: true,
        cashbackPercent: true,
        cashbackMinOrderValue: true,
        cashbackExpiresInDays: true,
        cashbackExpiryReminderEnabled: true,
      },
    })

    return NextResponse.json({ success: true, ...updated })
  } catch (error) {
    console.error('[PATCH /api/tenant/cashback/settings]', error)
    return NextResponse.json({ error: 'Erro ao salvar cashback.' }, { status: 500 })
  }
}
