import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const image = typeof body?.image === 'string' ? body.image.trim() : ''

    const product = await prisma.product.findFirst({
      where: { id: params.id, tenantId },
      select: { id: true },
    })
    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    await prisma.product.update({
      where: { id: params.id },
      data: { image: image || null },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error updating product image:', error)
    return NextResponse.json({ error: 'Erro ao atualizar imagem' }, { status: 500 })
  }
}
