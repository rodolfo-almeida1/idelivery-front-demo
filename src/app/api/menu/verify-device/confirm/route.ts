import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { confirmMenuDeviceOtp } from '@/lib/menu/customer-menu-device'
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
    const code = String(body?.code || '').trim()

    if (!tenantSlug || !phoneRaw || !deviceId || !code) {
      return NextResponse.json({ error: 'Dados incompletos.' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 })
    }

    const ip = getRequestIp(request)
    const byIp = rateLimiter.check(`menu-otp-confirm:ip:${ip}`, { windowMs: 60 * 1000, max: 15 })
    if (!byIp.allowed) {
      return NextResponse.json({ error: 'Muitas tentativas. Aguarde 1 minuto.' }, { status: 429 })
    }

    const result = await confirmMenuDeviceOtp({
      tenantId: tenant.id,
      phone: phoneRaw,
      deviceId,
      code,
    })
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    return NextResponse.json({ ok: true, sessionToken: result.sessionToken })
  } catch (error) {
    console.error('[POST /api/menu/verify-device/confirm]', error)
    return NextResponse.json({ error: 'Erro ao confirmar código.' }, { status: 500 })
  }
}
