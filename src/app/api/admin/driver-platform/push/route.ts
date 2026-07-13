import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'
import { prisma } from '@/lib/prisma/client'
import { sendFcmLegacyToToken } from '@/lib/driver-app/fcm-send'

/** Enviar push manual para um ou todos os pilotos da rede. */
export async function POST(request: NextRequest) {
  await requireRole('SUPER_ADMIN')

  const body = await request.json().catch(() => ({}))
  const title = String(body.title || '').trim()
  const message = String(body.message || '').trim()
  const targetId = typeof body.pilotId === 'string' ? body.pilotId : null // null = todos

  if (!title || !message)
    return NextResponse.json({ error: 'Título e mensagem obrigatórios' }, { status: 400 })

  const where = targetId
    ? { id: targetId, pushToken: { not: null } }
    : { isPoolApproved: true, pushToken: { not: null } }

  const pilots = await prisma.driverAccount.findMany({
    where,
    select: { id: true, pushToken: true, name: true },
  })

  if (pilots.length === 0)
    return NextResponse.json({ ok: true, sent: 0, message: 'Nenhum piloto com push token.' })

  const results = await Promise.allSettled(
    pilots.map((p) => sendFcmLegacyToToken(p.pushToken!, title, message, { type: 'ADMIN_PUSH' }))
  )

  const sent = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length

  return NextResponse.json({ ok: true, sent, total: pilots.length })
}
