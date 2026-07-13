/**
 * Verifica se o carrinho tem produto ou categoria com frete grátis.
 * POST /api/delivery/free-delivery-check
 * Body: { tenantSlug?, tenantId?, productIds: string[] }
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { cartQualifiesForItemFreeDelivery } from '@/lib/delivery/cart-free-delivery'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { tenantSlug, tenantId: bodyTenantId, productIds } = body

    let tenantId: string | null = null
    if (typeof tenantSlug === 'string' && tenantSlug.trim()) {
      const tenant = await prisma.tenant.findUnique({
        where: { slug: tenantSlug.trim() },
        select: { id: true },
      })
      tenantId = tenant?.id ?? null
    } else if (typeof bodyTenantId === 'string' && bodyTenantId.trim()) {
      tenantId = bodyTenantId.trim()
    }

    if (!tenantId) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const ids = Array.isArray(productIds)
      ? productIds.filter((id: unknown) => typeof id === 'string' && id.trim())
      : []

    const qualifies = await cartQualifiesForItemFreeDelivery(tenantId, ids)
    return NextResponse.json({ qualifies })
  } catch (error) {
    console.error('[delivery/free-delivery-check]', error)
    return NextResponse.json({ error: 'Erro ao verificar frete grátis' }, { status: 500 })
  }
}
