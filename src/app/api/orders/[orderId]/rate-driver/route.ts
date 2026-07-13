import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

/** Loja avalia piloto pool após entrega. */
export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId)
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const stars = Number(body.stars)
    if (!Number.isInteger(stars) || stars < 1 || stars > 5)
      return NextResponse.json({ error: 'Nota inválida (1-5)' }, { status: 400 })

    const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 500) : undefined

    // Verificar que o pedido é desta loja e foi entregue via pool
    const offer = await prisma.deliveryOffer.findFirst({
      where: { orderId: params.orderId, tenantId, status: 'accepted' },
      select: { acceptedByAccountId: true },
    })
    if (!offer?.acceptedByAccountId)
      return NextResponse.json({ error: 'Entrega pool não encontrada.' }, { status: 404 })

    const rating = await prisma.driverRating.upsert({
      where: { orderId: params.orderId },
      create: {
        orderId: params.orderId,
        tenantId,
        driverAccountId: offer.acceptedByAccountId,
        stars,
        comment: comment || null,
      },
      update: { stars, comment: comment || null },
    })

    return NextResponse.json({ ok: true, rating })
  } catch (e) {
    console.error('rate-driver error', e)
    return NextResponse.json({ error: 'Erro ao avaliar piloto' }, { status: 500 })
  }
}
