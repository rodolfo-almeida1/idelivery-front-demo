import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

type BulkProductAction = 'activate' | 'deactivate' | 'delete'

function parseIds(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return Array.from(new Set(input.map((id) => String(id || '').trim()).filter(Boolean)))
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const action = body?.action as BulkProductAction
    const ids = parseIds(body?.ids)

    if (!['activate', 'deactivate', 'delete'].includes(action)) {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    if (ids.length === 0) {
      return NextResponse.json({ error: 'Selecione ao menos um produto' }, { status: 400 })
    }

    const products = await prisma.product.findMany({
      where: { tenantId, id: { in: ids } },
      select: { id: true },
    })

    if (products.length !== ids.length) {
      return NextResponse.json({ error: 'Um ou mais produtos não foram encontrados' }, { status: 404 })
    }

    if (action === 'delete') {
      await prisma.product.deleteMany({ where: { tenantId, id: { in: ids } } })
      return NextResponse.json({ success: true, affectedCount: ids.length })
    }

    const isActive = action === 'activate'
    await prisma.product.updateMany({
      where: { tenantId, id: { in: ids } },
      data: { isActive },
    })

    return NextResponse.json({ success: true, affectedCount: ids.length, isActive })
  } catch (error) {
    console.error('Error applying bulk product action:', error)
    return NextResponse.json({ error: 'Erro ao aplicar ação em massa nos produtos' }, { status: 500 })
  }
}
