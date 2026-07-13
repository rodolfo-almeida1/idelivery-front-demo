import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { consumeTenantPasswordResetToken } from '@/lib/auth/tenant-password-reset'
import { prisma } from '@/lib/prisma/client'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const resetToken = String(body?.resetToken || '').trim()
    const newPassword = String(body?.newPassword || '')

    if (!resetToken || !newPassword) {
      return NextResponse.json({ error: 'Token e nova senha são obrigatórios.' }, { status: 400 })
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`forgot-pwd-reset:ip:${ip}`, { windowMs: 60 * 1000, max: 10 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const consumed = consumeTenantPasswordResetToken(resetToken)
    if (!consumed?.userId) {
      return NextResponse.json({ error: 'Link ou token inválido ou expirado. Solicite um novo código.' }, { status: 400 })
    }

    const hashed = await bcrypt.hash(newPassword, 10)
    await prisma.user.update({
      where: { id: consumed.userId },
      data: { password: hashed },
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao redefinir senha' },
      { status: 500 }
    )
  }
}
