import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { hashTenantOrganicInviteToken } from '@/lib/auth/tenant-organic-invite'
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
    if (!token || token.length < 10) {
      return NextResponse.json({ ok: false, error: 'Token inválido.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const rl = rateLimiter.check(`tenant-invite-lookup:${ip}`, { windowMs: 60_000, max: 40 })
    if (!rl.allowed) {
      return NextResponse.json({ ok: false, error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const hash = hashTenantOrganicInviteToken(token)
    const now = new Date()
    const user = await prisma.user.findFirst({
      where: {
        passwordInviteTokenHash: hash,
        passwordInviteExpiresAt: { gt: now },
        password: null,
        role: 'TENANT_OWNER',
      },
      include: { tenant: { select: { name: true, slug: true, onboardingCompleted: true } } },
    })

    if (!user?.tenant) {
      return NextResponse.json({ ok: false, error: 'Convite inválido ou expirado.' }, { status: 400 })
    }

    return NextResponse.json({
      ok: true,
      storeName: user.tenant.name,
      tenantSlug: user.tenant.slug,
      onboardingCompleted: Boolean(user.tenant.onboardingCompleted),
      /** Necessário para login automático após definir senha (quem tem o token já recebeu o e-mail). */
      loginEmail: user.email,
    })
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : 'Erro ao validar convite.' },
      { status: 500 }
    )
  }
}
