import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { createDeliveryOfferForOrder } from '@/lib/driver-app/pool'
import { prisma } from '@/lib/prisma/client'
import { logError } from '@/lib/monitoring/app-logger'

/** Loja envia pedido para a rede de entregadores (pool). */
export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const offer = await createDeliveryOfferForOrder(params.orderId, tenantId)

    await prisma.order.updateMany({
      where: { id: params.orderId, tenantId, deliveryDriverId: null },
      data: { status: 'READY' },
    })

    return NextResponse.json({
      ok: true,
      offerId: offer.id,
      expiresAt: offer.expiresAt.toISOString(),
    })
  } catch (e) {
    logError('release_to_pool_error', e)
    const msg = e instanceof Error ? e.message : 'Erro ao publicar na rede'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
