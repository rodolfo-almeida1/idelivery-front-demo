import { NextRequest, NextResponse } from 'next/server'
import { getCustomerLoyaltyWallet } from '@/lib/menu/customer-loyalty-wallet'
import { getMenuCustomerAuthFromRequest } from '@/lib/menu/menu-customer-auth'

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = request.nextUrl.searchParams.get('tenantSlug')?.trim()
    if (!tenantSlug) {
      return NextResponse.json({ error: 'tenantSlug é obrigatório.' }, { status: 400 })
    }

    const auth = await getMenuCustomerAuthFromRequest(request, tenantSlug)
    if (!auth) {
      return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 })
    }

    const wallet = await getCustomerLoyaltyWallet(auth.tenantId, auth.phone)
    if (!wallet) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })
    }

    return NextResponse.json(wallet)
  } catch (error) {
    console.error('[GET /api/menu/loyalty-wallet]', error)
    return NextResponse.json({ error: 'Erro ao consultar fidelidade.' }, { status: 500 })
  }
}
