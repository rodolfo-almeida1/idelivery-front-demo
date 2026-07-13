import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

async function resolveExtra(tenantId: string, productId: string, extraId: string) {
  const extra = await prisma.productExtra.findFirst({
    where: { id: extraId, productId },
    include: { product: { select: { tenantId: true } } },
  })
  if (!extra || extra.product.tenantId !== tenantId) return null
  return extra
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; extraId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await resolveExtra(auth.tenantId, params.id, params.extraId)
    if (!existing) return NextResponse.json({ error: 'Adicional não encontrado' }, { status: 404 })

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const data: Record<string, unknown> = {}
    if (body.name !== undefined) data.name = String(body.name).trim()
    if (body.price !== undefined) data.price = Number(body.price)
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive)
    if (body.isOutOfStock !== undefined) data.isOutOfStock = Boolean(body.isOutOfStock)

    const extra = await prisma.productExtra.update({ where: { id: params.extraId }, data })
    return NextResponse.json({ extra })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/products/[id]/extras/[extraId]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar adicional' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; extraId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await resolveExtra(auth.tenantId, params.id, params.extraId)
    if (!existing) return NextResponse.json({ error: 'Adicional não encontrado' }, { status: 404 })

    await prisma.productExtra.delete({ where: { id: params.extraId } })
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/products/[id]/extras/[extraId]]', e)
    return NextResponse.json({ error: 'Erro ao excluir adicional' }, { status: 500 })
  }
}
