import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getLoyaltyCardStatusByPhone } from '@/lib/loyalty/customer-loyalty-card'

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams
    const tenantSlug = params.get('tenantSlug')?.trim()
    const phone = params.get('phone')?.trim()
    if (!tenantSlug || !phone) {
      return NextResponse.json({ error: 'tenantSlug e phone são obrigatórios.' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })

    const status = await getLoyaltyCardStatusByPhone(tenant.id, phone)
    return NextResponse.json(status)
  } catch (error) {
    console.error('[GET /api/loyalty-card/status]', error)
    return NextResponse.json({ error: 'Erro ao consultar fidelidade.' }, { status: 500 })
  }
}
