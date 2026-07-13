import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

/**
 * Define a ordem de exibição dos produtos de uma categoria (campo `order`: 0, 1, 2, …).
 */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const categoryId = body?.categoryId
    const orderedIds = body?.orderedIds

    if (typeof categoryId !== 'string' || !categoryId) {
      return NextResponse.json({ error: 'categoryId inválido' }, { status: 400 })
    }
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json({ error: 'Lista de ids inválida' }, { status: 400 })
    }
    if (!orderedIds.every((id: unknown) => typeof id === 'string' && id.length > 0)) {
      return NextResponse.json({ error: 'Todos os ids devem ser strings' }, { status: 400 })
    }

    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
      select: { id: true },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const existing = await prisma.product.findMany({
      where: { tenantId, categoryId },
      select: { id: true },
    })
    const allowed = new Set(existing.map((p) => p.id))
    if (orderedIds.length !== allowed.size) {
      return NextResponse.json(
        { error: 'A lista deve incluir todos os produtos da categoria, na nova ordem.' },
        { status: 400 }
      )
    }
    if (new Set(orderedIds).size !== orderedIds.length) {
      return NextResponse.json({ error: 'Ids duplicados na lista' }, { status: 400 })
    }
    for (const id of orderedIds) {
      if (!allowed.has(id)) {
        return NextResponse.json({ error: 'Id de produto inválido para esta categoria' }, { status: 400 })
      }
    }

    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.product.update({
          where: { id },
          data: { order: index },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('POST /api/products/reorder', error)
    return NextResponse.json({ error: 'Erro ao salvar ordem' }, { status: 500 })
  }
}
