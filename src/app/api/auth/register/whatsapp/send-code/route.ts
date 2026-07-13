import { NextRequest, NextResponse } from 'next/server'
import { createSignupWhatsAppCode } from '@/lib/auth/signup-whatsapp-verification'
import { normalizeToBrazilPhoneDigitsForUrl } from '@/lib/utils/brazil-phone'
import { getSalesWhatsAppIntegration, sendSalesWhatsAppMessage } from '@/lib/marketing/sales-whatsapp'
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
    if (!phone) {
      return NextResponse.json({ error: 'Informe um WhatsApp válido com DDD.' }, { status: 400 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`signup-wa-send:ip:${ip}`, { windowMs: 60 * 1000, max: 5 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações. Aguarde 1 minuto.' }, { status: 429 })
    }
    const byPhone = rateLimiter.check(`signup-wa-send:phone:${phone}`, { windowMs: 60 * 1000, max: 3 })
    if (!byPhone.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações para este número. Aguarde 1 minuto.' }, { status: 429 })
    }

    const codeResult = createSignupWhatsAppCode(phone)
    if (!codeResult.ok) {
      return NextResponse.json({ error: codeResult.error }, { status: 429 })
    }

    const integration = await getSalesWhatsAppIntegration()
    const message = [
      'Codigo de verificacao iDelivery:',
      `*${codeResult.code}*`,
      '',
      'Esse codigo expira em 10 minutos.',
      'Se nao foi voce, ignore esta mensagem.',
    ].join('\n')

    // O envio do OTP de cadastro não deve depender do toggle de campanhas comerciais.
    // Mesmo com automação comercial desativada, o canal deve poder enviar códigos.
    const sent = await sendSalesWhatsAppMessage({
      humanized: false,
      toPhone: phone,
      message,
      integration: { ...integration, enabled: true },
    })

    if (!sent.success) {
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
