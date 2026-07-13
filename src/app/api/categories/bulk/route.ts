import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

type BulkCategoryAction = 'activate' | 'deactivate' | 'delete'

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
    const action = body?.action as BulkCategoryAction
    const ids = parseIds(body?.ids)

    if (!['activate', 'deactivate', 'delete'].includes(action)) {
      return NextResponse.json({ error: 'Ação inválida' }, { status: 400 })
    }

    if (ids.length === 0) {
      return NextResponse.json({ error: 'Selecione ao menos uma categoria' }, { status: 400 })
    }

    const categories = await prisma.category.findMany({
      where: { tenantId, id: { in: ids } },
      select: {
        id: true,
        name: true,
        _count: { select: { products: true } },
      },
    })

    if (categories.length !== ids.length) {
      return NextResponse.json({ error: 'Uma ou mais categorias não foram encontradas' }, { status: 404 })
    }

    if (action === 'delete') {
      await prisma.$transaction(async (tx) => {
        await tx.product.deleteMany({ where: { tenantId, categoryId: { in: ids } } })
        await tx.category.deleteMany({ where: { tenantId, id: { in: ids } } })
      })
      return NextResponse.json({ success: true, affectedCount: ids.length })
    }

    const isActive = action === 'activate'
    await prisma.category.updateMany({
      where: { tenantId, id: { in: ids } },
      data: { isActive },
    })

    return NextResponse.json({ success: true, affectedCount: ids.length, isActive })
  } catch (error) {
    console.error('Error applying bulk category action:', error)
    return NextResponse.json({ error: 'Erro ao aplicar ação em massa nas categorias' }, { status: 500 })
  }
}
