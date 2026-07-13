import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import {
  lookupManualOrderCustomerByPhone,
  searchManualOrderCustomersByName,
} from '@/server/queries/manual-order-customer-lookup'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { searchParams } = request.nextUrl
    const phoneRaw = searchParams.get('phone')?.trim() ?? ''
    const nameRaw = searchParams.get('name')?.trim() ?? ''

    const phoneDigits = normalizeDigits(phoneRaw)
    if (phoneDigits.length >= 10) {
      const customer = await lookupManualOrderCustomerByPhone(tenantId, phoneRaw)
      return NextResponse.json({ mode: 'phone' as const, customer })
    }

    if (nameRaw.length >= 2) {
      const suggestions = await searchManualOrderCustomersByName(tenantId, nameRaw, 15)
      return NextResponse.json({ mode: 'name' as const, suggestions })
    }

    return NextResponse.json({ mode: 'none' as const, customer: null, suggestions: [] as const })
  } catch (e) {
    console.error('[GET /api/tenant/customers/lookup]', e)
    return NextResponse.json({ error: 'Erro ao buscar cliente' }, { status: 500 })
  }
}
