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

    const body = (await request.json().catch(() => ({}))) as { name?: string; price?: number; kind?: string }
    if (!body.name?.trim()) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })

    const extra = await prisma.productExtra.create({
      data: {
        name: body.name.trim(),
        price: body.price ?? 0,
        kind: body.kind ?? 'EXTRA',
        productId: params.id,
      },
    })

    return NextResponse.json({ extra }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/products/[id]/extras]', e)
    return NextResponse.json({ error: 'Erro ao criar adicional' }, { status: 500 })
  }
}
