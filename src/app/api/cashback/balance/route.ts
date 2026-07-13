import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getCashbackBalanceByPhone, normalizeCashbackPhone } from '@/lib/cashback/customer-cashback'

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams
    const tenantSlug = params.get('tenantSlug')?.trim()
    const phoneRaw = params.get('phone')?.trim()
    if (!tenantSlug || !phoneRaw) {
      return NextResponse.json({ error: 'tenantSlug e phone são obrigatórios.' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: {
        id: true,
        cashbackEnabled: true,
        cashbackPercent: true,
        cashbackMinOrderValue: true,
        cashbackExpiresInDays: true,
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })

    const phone = normalizeCashbackPhone(phoneRaw)
    const balance = tenant.cashbackEnabled ? await getCashbackBalanceByPhone(tenant.id, phone) : 0

    return NextResponse.json({
      enabled: tenant.cashbackEnabled,
      phone,
      balance,
      cashbackPercent: tenant.cashbackPercent,
      cashbackMinOrderValue: tenant.cashbackMinOrderValue,
      cashbackExpiresInDays: tenant.cashbackExpiresInDays,
    })
  } catch (error) {
    console.error('[GET /api/cashback/balance]', error)
    return NextResponse.json({ error: 'Erro ao consultar cashback.' }, { status: 500 })
  }
}
