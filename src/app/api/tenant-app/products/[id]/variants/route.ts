import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const product = await prisma.product.findFirst({ where: { id: params.id, tenantId: auth.tenantId } })
    if (!product) return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as { name?: string; price?: number; variantGroup?: string }
    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })

    const variant = await prisma.productVariant.create({
      data: {
        name: body.name.trim(),
        price: body.price ?? 0,
        variantGroup: body.variantGroup?.trim() || null,
        productId: params.id,
      },
    })

    return NextResponse.json({ variant }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/products/[id]/variants]', e)
    return NextResponse.json({ error: 'Erro ao criar variação' }, { status: 500 })
  }
}
