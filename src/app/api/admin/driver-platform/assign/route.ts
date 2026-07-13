import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { sendFcmLegacyToToken } from '@/lib/driver-app/fcm-send'

/** Admin força atribuição de um piloto pool a um pedido específico. */
export async function POST(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const body = await request.json().catch(() => ({}))
  const offerId = String(body.offerId || '').trim()
  const pilotId = String(body.pilotId || '').trim()

  if (!offerId || !pilotId)
    return NextResponse.json({ error: 'offerId e pilotId obrigatórios' }, { status: 400 })

  const offer = await prisma.deliveryOffer.findUnique({
    where: { id: offerId },
    include: {
      order: { select: { id: true, orderNumber: true, deliveryAddress: true } },
    },
  })
  if (!offer) return NextResponse.json({ error: 'Oferta não encontrada' }, { status: 404 })
  if (offer.status === 'accepted')
    return NextResponse.json({ error: 'Oferta já aceita' }, { status: 409 })

  const pilot = await prisma.driverAccount.findUnique({
    where: { id: pilotId },
    select: { id: true, name: true, pushToken: true },
  })
  if (!pilot) return NextResponse.json({ error: 'Piloto não encontrado' }, { status: 404 })

  await prisma.deliveryOffer.update({
    where: { id: offerId },
    data: {
      status: 'accepted',
      acceptedAt: new Date(),
      acceptedByAccountId: pilotId,
    },
  })

  if (pilot.pushToken) {
    await sendFcmLegacyToToken(
      pilot.pushToken,
      'Corrida atribuída',
      `Admin atribuiu o pedido #${offer.order.orderNumber} a você.`,
      { type: 'ADMIN_ASSIGN', orderId: offer.order.id }
    ).catch(() => {})
  }

  return NextResponse.json({ ok: true, pilotName: pilot.name })
}
