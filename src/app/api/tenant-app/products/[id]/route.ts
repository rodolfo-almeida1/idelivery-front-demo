import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const product = await prisma.product.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
      include: {
        category: { select: { id: true, name: true } },
        variants: { select: { id: true, name: true, price: true, variantGroup: true, isActive: true } },
        extras: { select: { id: true, name: true, price: true, kind: true, isActive: true, isOutOfStock: true } },
      },
    })

    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    return NextResponse.json({ product })
  } catch (e) {
    console.error('[GET /api/tenant-app/products/[id]]', e)
    return NextResponse.json({ error: 'Erro ao carregar produto' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.product.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!exists) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const allowed = ['name', 'description', 'price', 'comparePrice', 'categoryId', 'isActive', 'isFeatured', 'order', 'tags', 'trackStock', 'stockQty', 'image']
    const data: Record<string, unknown> = {}

    for (const key of allowed) {
      if (body[key] !== undefined) data[key] = body[key]
    }

    if (data.name !== undefined && !String(data.name).trim()) {
      return NextResponse.json({ error: 'Nome não pode ser vazio' }, { status: 400 })
    }

    if (data.categoryId) {
      const cat = await prisma.category.findFirst({ where: { id: String(data.categoryId), tenantId: auth.tenantId } })
      if (!cat) return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const product = await prisma.product.update({
      where: { id: params.id },
      data,
      include: { category: { select: { id: true, name: true } } },
    })

    return NextResponse.json({ product })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/products/[id]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar produto' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const exists = await prisma.product.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!exists) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

    await prisma.product.delete({ where: { id: params.id } })
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/products/[id]]', e)
    return NextResponse.json({ error: 'Erro ao excluir produto' }, { status: 500 })
  }
}
