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

    const { id } = params
    const body = await request.json()
    const { isActive } = body

    if (typeof isActive !== 'boolean') {
      return NextResponse.json({ error: 'Valor inválido para isActive' }, { status: 400 })
    }

    // Verifica se o produto pertence ao tenant
    const product = await prisma.product.findUnique({
      where: { id },
      select: { tenantId: true }
    })

    if (!product || product.tenantId !== tenantId) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: { isActive }
    })

    return NextResponse.json({ product: updatedProduct })
  } catch (error) {
    console.error('Error updating product status:', error)
    return NextResponse.json({ error: 'Erro ao atualizar status do produto' }, { status: 500 })
  }
}
