import { NextRequest, NextResponse } from 'next/server'
import { verifySignupWhatsAppCode } from '@/lib/auth/signup-whatsapp-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const rawPhone = String(body?.phone || '')
    const phone = normalizeToBrazilPhoneDigitsForUrl(rawPhone)
    const code = String(body?.code || '').replace(/\D/g, '').slice(0, 6)

    if (!phone) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido com DDD.' }, { status: 400 })
    }
    if (code.length !== 6) {
      return NextResponse.json({ error: 'Informe um código de 6 dígitos.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`signup-wa-verify:ip:${ip}`, { windowMs: 60 * 1000, max: 15 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const result = verifySignupWhatsAppCode(phone, code)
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
