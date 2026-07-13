import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { getClientsByTenant } from '@/server/queries/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = request.nextUrl
    const search = searchParams.get('search')?.trim() ?? ''
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') ?? '30', 10)))
    const sortRaw = searchParams.get('sortBy') ?? 'lastOrder'
    const sortBy = (['orders', 'total', 'lastOrder'].includes(sortRaw) ? sortRaw : 'lastOrder') as
      | 'orders'
      | 'total'
      | 'lastOrder'

    const result = await getClientsByTenant(auth.tenantId, {
      page,
      limit,
      search: search || undefined,
      sortBy,
    })

    const clients = result.clients.map((c) => ({
      id: c.id,
      userId: c.userId,
      name: c.name?.trim() || null,
      email: c.email?.trim() || null,
      phone: c.phone,
      orderCount: c.orderCount,
      totalSpent: c.totalSpent,
      lastOrderAt: c.lastOrderAt.toISOString(),
    }))

    return NextResponse.json({
      clients,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/clients]', e)
    return NextResponse.json({ error: 'Erro ao carregar clientes' }, { status: 500 })
  }
}
