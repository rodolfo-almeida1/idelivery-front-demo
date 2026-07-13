import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { createMenuDeviceOtpChallenge } from '@/lib/menu/customer-menu-device'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import { rateLimiter } from '@/lib/security/rate-limiter'

function getRequestIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const first = forwarded.split(',')[0]?.trim()
  return first || req.headers.get('x-real-ip') || 'unknown'
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const tenantSlug = String(body?.tenantSlug || '').trim()
    const phoneRaw = String(body?.phone || '').trim()
    const deviceId = String(body?.deviceId || '').trim()

    if (!tenantSlug || !phoneRaw || !deviceId) {
      return NextResponse.json({ error: 'tenantSlug, phone e deviceId são obrigatórios.' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, name: true, whatsappEnabled: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })
    }
    if (!tenant.whatsappEnabled) {
      return NextResponse.json(
        { error: 'Esta loja ainda não tem WhatsApp configurado para verificação.' },
        { status: 503 }
      )
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`menu-otp-send:ip:${ip}`, { windowMs: 60 * 1000, max: 8 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações. Aguarde 1 minuto.' }, { status: 429 })
    }
    const byPhone = rateLimiter.check(`menu-otp-send:phone:${phoneRaw}`, { windowMs: 60 * 1000, max: 3 })
    if (!byPhone.allowed) {
      return NextResponse.json({ error: 'Muitas solicitações para este número. Aguarde 1 minuto.' }, { status: 429 })
    }

    const codeResult = await createMenuDeviceOtpChallenge({
      tenantId: tenant.id,
      phone: phoneRaw,
      deviceId,
    })
    if (!codeResult.ok) {
      return NextResponse.json(
        { error: codeResult.error, retryAfterMs: codeResult.retryAfterMs },
        { status: 429 }
      )
    }

    const message = [
      `*${tenant.name}* — verificação do cardápio`,
      '',
      `Seu código: *${codeResult.code}*`,
      '',
      'Válido por 10 minutos. Se não foi você, ignore esta mensagem.',
    ].join('\n')

    const sent = await sendWhatsAppMessage(tenant.id, phoneRaw, message, {
      bypassBotPause: true,
      splitLongMessages: false,
      idempotencyKeyBase: `menu-device-otp:${tenant.id}:${phoneRaw}:${Date.now()}`,
    })
    if (!sent.success) {
      return NextResponse.json(
        { error: sent.error || 'Não foi possível enviar o código no WhatsApp.' },
        { status: 503 }
      )
    }

    return NextResponse.json({ ok: true, expiresInSec: codeResult.expiresInSec })
  } catch (error) {
    console.error('[POST /api/menu/verify-device/send-code]', error)
    return NextResponse.json({ error: 'Erro ao enviar código.' }, { status: 500 })
  }
}
