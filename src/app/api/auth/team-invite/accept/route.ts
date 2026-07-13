import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma/client'
import { hashTeamInviteToken } from '@/lib/auth/team-invite'
import { defaultLandingPath, parseStaffPermissions, resolveUserTenantScopes } from '@/lib/auth/tenant-permissions'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const token = String(body?.token || '').trim()
    const newPassword = String(body?.newPassword || '')

    if (!token || token.length < 10) {
      return NextResponse.json({ ok: false, error: 'Token inválido.' }, { status: 400 })
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`team-invite-accept:${ip}`, { windowMs: 60_000, max: 15 })
    if (!rl.allowed) {
      return NextResponse.json({ ok: false, error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const hash = hashTeamInviteToken(token)
    const now = new Date()

    const user = await prisma.user.findFirst({
      where: {
        passwordInviteTokenHash: hash,
        passwordInviteExpiresAt: { gt: now },
        password: null,
        role: 'TENANT_STAFF',
        isActive: true,
      },
      include: { staff: { select: { permissions: true } } },
    })

    if (!user) {
      return NextResponse.json({ ok: false, error: 'Convite inválido ou expirado.' }, { status: 400 })
    }

    const hashed = await bcrypt.hash(newPassword, 10)
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        passwordInviteTokenHash: null,
        passwordInviteExpiresAt: null,
      },
    })

    const perms = parseStaffPermissions(user.staff?.permissions)
    const scopes = resolveUserTenantScopes({
      role: 'TENANT_STAFF',
      staffPermissions: perms,
    })

    return NextResponse.json({
      ok: true,
      redirectTo: defaultLandingPath(scopes),
    })
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Erro ao definir senha.' },
      { status: 500 }
    )
  }
}
