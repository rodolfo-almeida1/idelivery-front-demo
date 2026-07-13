import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

async function resolveVariant(tenantId: string, productId: string, variantId: string) {
  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, productId },
    include: { product: { select: { tenantId: true } } },
  })
  if (!variant || variant.product.tenantId !== tenantId) return null
  return variant
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; variantId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await resolveVariant(auth.tenantId, params.id, params.variantId)
    if (!existing) return NextResponse.json({ error: 'Variação não encontrada' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    if (body.name !== undefined) data.name = String(body.name).trim()
    if (body.price !== undefined) data.price = Number(body.price)
    if (body.variantGroup !== undefined) data.variantGroup = body.variantGroup ? String(body.variantGroup).trim() : null
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive)

    const variant = await prisma.productVariant.update({ where: { id: params.variantId }, data })
    return NextResponse.json({ variant })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/products/[id]/variants/[variantId]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar variação' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; variantId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await resolveVariant(auth.tenantId, params.id, params.variantId)
    if (!existing) return NextResponse.json({ error: 'Variação não encontrada' }, { status: 404 })

    await prisma.productVariant.delete({ where: { id: params.variantId } })
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/products/[id]/variants/[variantId]]', e)
    return NextResponse.json({ error: 'Erro ao excluir variação' }, { status: 500 })
  }
}
