import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

/**
 * Define a ordem de exibição das categorias (campo `order`: 0, 1, 2, …).
 * `orderedIds` deve listar exatamente as mesmas categorias do tenant (mesmo conjunto de ids).
 */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const orderedIds = body?.orderedIds
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json({ error: 'Lista de ids inválida' }, { status: 400 })
    }
    if (!orderedIds.every((id: unknown) => typeof id === 'string' && id.length > 0)) {
      return NextResponse.json({ error: 'Todos os ids devem ser strings' }, { status: 400 })
    }

    const existing = await prisma.category.findMany({
      where: { tenantId },
      select: { id: true },
    })
    const allowed = new Set(existing.map((c) => c.id))
    if (orderedIds.length !== allowed.size) {
      return NextResponse.json(
        { error: 'A lista deve incluir todas as categorias da loja, na nova ordem.' },
        { status: 400 }
      )
    }
    if (new Set(orderedIds).size !== orderedIds.length) {
      return NextResponse.json({ error: 'Ids duplicados na lista' }, { status: 400 })
    }
    for (const id of orderedIds) {
      if (!allowed.has(id)) {
        return NextResponse.json({ error: 'Id de categoria inválido para este tenant' }, { status: 400 })
      }
    }

    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.category.update({
          where: { id },
          data: { order: index },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('POST /api/categories/reorder', error)
    return NextResponse.json({ error: 'Erro ao salvar ordem' }, { status: 500 })
  }
}
