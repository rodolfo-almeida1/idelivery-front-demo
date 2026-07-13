import { NextRequest, NextResponse } from 'next/server'
import {
  normalizeLoginEmail,
  resolvePasswordResetUser,
} from '@/lib/auth/credentials-login-shared'
import {
  abortTenantPasswordResetSession,
  createTenantPasswordResetCode,
  tenantPasswordResetSessionKey,
} from '@/lib/auth/tenant-password-reset'
import { sendBrevoTransactionalEmail } from '@/lib/email/brevo-transactional'
import { getSalesWhatsAppIntegration, sendSalesWhatsAppMessage } from '@/lib/marketing/sales-whatsapp'
import { rateLimiter } from '@/lib/security/rate-limiter'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'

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
    const rawEmail = String(body?.email || '')
    const email = normalizeLoginEmail(rawEmail)
    const channel = String(body?.channel || '').toLowerCase() === 'whatsapp' ? 'whatsapp' : 'email'
    const tenantSlug = body?.tenantSlug != null ? String(body.tenantSlug) : ''

    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }
    if (channel !== 'email' && channel !== 'whatsapp') {
      return NextResponse.json({ error: 'Canal inválido.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`forgot-pwd-send:ip:${ip}`, { windowMs: 60 * 1000, max: 8 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações. Aguarde 1 minuto.' }, { status: 429 })
    }
    const byEmail = rateLimiter.check(`forgot-pwd-send:addr:${email}`, { windowMs: 60 * 1000, max: 3 })
    if (!byEmail.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações para este e-mail. Aguarde 1 minuto.' }, { status: 429 })
    }

    const resolved = await resolvePasswordResetUser({ email, tenantSlug: tenantSlug || undefined })
    if (resolved.ok === false && resolved.reason === 'multi_tenant') {
      return NextResponse.json({
        ok: false,
        multiTenantRequired: true,
        tenants: resolved.options,
      })
    }
    if (resolved.ok === false && resolved.reason === 'not_found') {
      return NextResponse.json({ ok: true })
    }

    const user = resolved.user
    const sessionKey = tenantPasswordResetSessionKey(email, user.id)
    const codeResult = createTenantPasswordResetCode(sessionKey, user.id)
    if (!codeResult.ok) {
      return NextResponse.json({ error: codeResult.error }, { status: 429 })
    }

    if (channel === 'email') {
      const target = normalizeLoginEmail(user.email)
      const html = [
        '<p>Seu código para redefinir a senha do <strong>painel iDelivery</strong>:</p>',
        `<p style="font-size:28px;font-weight:bold;letter-spacing:4px">${codeResult.code}</p>`,
        '<p>Este código expira em 10 minutos.</p>',
        '<p>Se você não solicitou, ignore este e-mail.</p>',
      ].join('')
      const sent = await sendBrevoTransactionalEmail({
        to: [target],
        subject: 'Código para redefinir sua senha — iDelivery',
        html,
      })
      if (!sent.sent) {
        abortTenantPasswordResetSession(sessionKey)
        return NextResponse.json({ error: sent.message }, { status: 503 })
      }
      return NextResponse.json({ ok: true })
    }

    const rawPhone = String(user.phone || user.tenant?.phone || '').trim()
    const phone = normalizeToBrazilPhoneDigitsForUrl(rawPhone)
    if (!phone) {
      abortTenantPasswordResetSession(sessionKey)
      return NextResponse.json(
        {
          error:
            'Não há telefone cadastrado para esta conta. Cadastre o telefone da loja ou da sua conta e tente pelo e-mail.',
        },
        { status: 400 }
      )
    }

    const integration = await getSalesWhatsAppIntegration()
    const message = [
      'Codigo para redefinir senha do painel iDelivery:',
      `*${codeResult.code}*`,
      '',
      'Expira em 10 minutos.',
      'Se nao foi voce, ignore.',
    ].join('\n')

    const sent = await sendSalesWhatsAppMessage({
      toPhone: phone,
      message,
      integration: { ...integration, enabled: true },
    })

    if (!sent.success) {
      abortTenantPasswordResetSession(sessionKey)
      return NextResponse.json(
        { error: sent.error || 'Não foi possível enviar o código no WhatsApp.' },
        { status: 503 }
      )
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao enviar código' },
      { status: 500 }
    )
  }
}
