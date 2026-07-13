import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { isValidExpoPushToken } from '@/lib/tenant-app/expo-push-send'

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = (await request.json().catch(() => null)) as { token?: string } | null
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    if (!token || !isValidExpoPushToken(token)) {
      return NextResponse.json({ error: 'Token Expo Push inválido' }, { status: 400 })
    }

    await prisma.user.update({
      where: { id: auth.userId },
      data: {
        expoPushToken: token,
        expoPushTokenUpdatedAt: new Date(),
      },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('tenant-app push-token:', e)
    return NextResponse.json({ error: 'Erro ao guardar token' }, { status: 500 })
  }
}
