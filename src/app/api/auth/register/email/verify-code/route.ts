import { NextRequest, NextResponse } from 'next/server'
import { verifySignupEmailCode, normalizeSignupEmail } from '@/lib/auth/signup-email-verification'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const email = normalizeSignupEmail(String(body?.email || ''))
    const code = String(body?.code || '').replace(/\D/g, '').slice(0, 6)

    if (!email) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }
    if (code.length !== 6) {
      return NextResponse.json({ error: 'Informe um código de 6 dígitos.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`signup-email-verify:ip:${ip}`, { windowMs: 60 * 1000, max: 20 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const result = verifySignupEmailCode(email, code)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json({ ok: true, verificationToken: result.verificationToken })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao validar código' },
      { status: 500 }
    )
  }
}
