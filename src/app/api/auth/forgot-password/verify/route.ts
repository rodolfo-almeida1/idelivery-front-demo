import { NextRequest, NextResponse } from 'next/server'
import { normalizeLoginEmail, resolvePasswordResetUser } from '@/lib/auth/credentials-login-shared'
import {
  tenantPasswordResetSessionKey,
  verifyTenantPasswordResetCode,
} from '@/lib/auth/tenant-password-reset'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = normalizeLoginEmail(String(body?.email || ''))
    const code = String(body?.code || '').trim().replace(/\D/g, '')
    const tenantSlug = body?.tenantSlug != null ? String(body.tenantSlug) : ''

    if (!email || !code || code.length < 4) {
      return NextResponse.json({ error: 'E-mail e código são obrigatórios.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`forgot-pwd-verify:ip:${ip}`, { windowMs: 60 * 1000, max: 20 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const resolved = await resolvePasswordResetUser({ email, tenantSlug: tenantSlug || undefined })
    if (!resolved.ok) {
      return NextResponse.json({ error: 'Não foi possível validar. Solicite um novo código.' }, { status: 400 })
    }

    const sessionKey = tenantPasswordResetSessionKey(email, resolved.user.id)
    const v = verifyTenantPasswordResetCode(sessionKey, code)
    if (!v.ok) {
      return NextResponse.json({ error: v.error }, { status: 400 })
    }

    return NextResponse.json({ ok: true, resetToken: v.resetToken })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao validar código' },
      { status: 500 }
    )
  }
}
