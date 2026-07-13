import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { readGarcomSessionToken } from '@/lib/presencial/presencial-access'
import { verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'

export async function GET(request: NextRequest) {
  try {
    const raw = readGarcomSessionToken(request)
    const session = raw ? verifyGarcomSessionToken(raw) : null
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const [comandasOpen, draftItemsPending, itemsSentToday] = await Promise.all([
      prisma.comanda.count({
        where: { tenantId: session.tenantId, status: 'OPEN' },
      }),
      prisma.comandaItem.count({
        where: {
          kitchenStatus: 'DRAFT',
          comanda: { tenantId: session.tenantId, status: 'OPEN' },
        },
      }),
      prisma.comandaItem.count({
        where: {
          kitchenStatus: { in: ['SENT', 'PREPARING', 'READY', 'SERVED'] },
          sentToKitchenAt: { gte: startOfDay },
          comanda: { tenantId: session.tenantId },
          addedByWaiterId: session.waiterId,
        },
      }),
    ])

    return NextResponse.json({ comandasOpen, draftItemsPending, itemsSentToday })
  } catch (e) {
    console.error('[waiter-app shift-stats]', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
