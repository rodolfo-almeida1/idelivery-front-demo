import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  abortSignupEmailSession,
  createSignupEmailCode,
  normalizeSignupEmail,
} from '@/lib/auth/signup-email-verification'
import { sendBrevoTransactionalEmail } from '@/lib/email/brevo-transactional'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const raw = String(body?.email || '')
    const email = normalizeSignupEmail(raw)
    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`signup-email-send:ip:${ip}`, { windowMs: 60 * 1000, max: 8 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações. Aguarde 1 minuto.' }, { status: 429 })
    }
    const byEmail = rateLimiter.check(`signup-email-send:addr:${email}`, { windowMs: 60 * 1000, max: 3 })
    if (!byEmail.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações para este e-mail. Aguarde 1 minuto.' }, { status: 429 })
    }

    const codeResult = createSignupEmailCode(email)
    if (!codeResult.ok) {
      return NextResponse.json({ error: codeResult.error }, { status: 429 })
    }

    const html = [
      '<p>Seu código de verificação <strong>iDelivery</strong>:</p>',
      `<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${codeResult.code}</p>`,
      '<p>Este código expira em 10 minutos.</p>',
      '<p>Se você não solicitou este cadastro, ignore este e-mail.</p>',
    ].join('')

    const sent = await sendBrevoTransactionalEmail({
      to: [email],
      subject: 'Seu código de verificação iDelivery',
      html,
    })

    if (!sent.sent) {
      abortSignupEmailSession(email)
      return NextResponse.json({ error: sent.message }, { status: 503 })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao enviar código' },
      { status: 500 }
    )
  }
}
