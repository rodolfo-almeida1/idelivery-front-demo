import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as { orderedIds?: string[] }
    if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
      return NextResponse.json({ error: 'orderedIds obrigatório' }, { status: 400 })
    }

    await prisma.$transaction(
      body.orderedIds.map((id, index) =>
        prisma.category.updateMany({
          where: { id, tenantId: auth.tenantId },
          data: { order: index },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[POST /api/tenant-app/categories/reorder]', e)
    return NextResponse.json({ error: 'Erro ao reordenar categorias' }, { status: 500 })
  }
}
