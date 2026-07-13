import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import { readGarcomSessionToken } from '@/lib/presencial/presencial-access'
import { verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'

function normalizePin(pin: unknown): string | null {
  if (typeof pin !== 'string') return null
  const d = pin.replace(/\D/g, '')
  if (d.length < 4 || d.length > 6) return null
  return d
}

export async function POST(request: NextRequest) {
  try {
    const raw = readGarcomSessionToken(request)
    const session = raw ? verifyGarcomSessionToken(raw) : null
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const currentPin = normalizePin(body?.currentPin)
    const newPin = normalizePin(body?.newPin)
    if (!currentPin || !newPin) {
      return NextResponse.json({ error: 'PIN atual e novo (4–6 dígitos) obrigatórios' }, { status: 400 })
    }

    const waiter = await prisma.presencialWaiter.findFirst({
      where: { id: session.waiterId, tenantId: session.tenantId, isActive: true },
    })
    if (!waiter) {
      return NextResponse.json({ error: 'Garçom inativo' }, { status: 403 })
    }

    const ok = await bcrypt.compare(currentPin, waiter.pinHash)
    if (!ok) {
      return NextResponse.json({ error: 'PIN atual incorreto' }, { status: 401 })
    }

    await prisma.presencialWaiter.update({
      where: { id: waiter.id },
      data: { pinHash: await bcrypt.hash(newPin, 10) },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[waiter-app change-pin]', e)
    return NextResponse.json({ error: 'Erro ao alterar PIN' }, { status: 500 })
  }
}
