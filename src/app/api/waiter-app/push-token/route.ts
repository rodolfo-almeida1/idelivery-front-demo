import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'
import { readGarcomSessionToken } from '@/lib/presencial/presencial-access'

/** Registra token Expo Push do dispositivo (itens prontos, alertas de salão — quando enviados pelo servidor). */
export async function POST(request: NextRequest) {
  try {
    const raw = readGarcomSessionToken(request)
    const session = raw ? verifyGarcomSessionToken(raw) : null
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    if (!token || token.length < 10) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 400 })
    }

    await prisma.presencialWaiter.update({
      where: { id: session.waiterId, tenantId: session.tenantId },
      data: {
        pushToken: token,
        pushTokenUpdatedAt: new Date(),
      },
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[waiter-app push-token]', error)
    return NextResponse.json({ error: 'Erro ao guardar token' }, { status: 500 })
  }
}
