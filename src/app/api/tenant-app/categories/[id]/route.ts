import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.category.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!exists) return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    for (const key of ['name', 'description', 'isActive', 'order']) {
      if (body[key] !== undefined) data[key] = body[key]
    }
    if (data.name !== undefined && !String(data.name).trim()) {
      return NextResponse.json({ error: 'Nome não pode ser vazio' }, { status: 400 })
    }

    const category = await prisma.category.update({ where: { id: params.id }, data })
    return NextResponse.json({ category })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/categories/[id]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar categoria' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.category.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
    })
    if (!exists) return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })

    await prisma.$transaction(async (tx) => {
      await tx.product.deleteMany({ where: { categoryId: params.id, tenantId: auth.tenantId } })
      await tx.category.delete({ where: { id: params.id } })
    })
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/categories/[id]]', e)
    return NextResponse.json({ error: 'Erro ao excluir categoria' }, { status: 500 })
  }
}
