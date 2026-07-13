import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/config'

const SETTINGS_KEY = 'DRIVER_PLATFORM_SETTINGS'

/** Configurações globais da plataforma de entregadores (stored in env/memory — DB pode ser adicionado depois). */
export async function GET() {
  await requireRole('SUPER_ADMIN')

  return NextResponse.json({
    offerExpiresInSeconds: Number(process.env.DRIVER_OFFER_EXPIRES_SECONDS || 90),
    poolAutoApprove: process.env.DRIVER_POOL_AUTO_APPROVE === 'true',
    maxActiveOffersPerPilot: Number(process.env.DRIVER_MAX_CONCURRENT_OFFERS || 3),
    platformFeePercent: Number(process.env.DRIVER_PLATFORM_FEE_PERCENT || 0),
    minDeliveryFee: Number(process.env.DRIVER_MIN_DELIVERY_FEE || 0),
    supportPhone: process.env.DRIVER_PLATFORM_SUPPORT_PHONE || '',
    settingsKey: SETTINGS_KEY,
  })
}

export async function PATCH(request: NextRequest) {
  await requireRole('SUPER_ADMIN')
  const body = await request.json().catch(() => ({}))
  // Validações básicas
  const fields = ['offerExpiresInSeconds', 'maxActiveOffersPerPilot', 'platformFeePercent', 'minDeliveryFee', 'supportPhone', 'poolAutoApprove'] as const
  const received = fields.filter((f) => f in body)
  if (received.length === 0) return NextResponse.json({ error: 'Nenhum campo enviado' }, { status: 400 })

  // Em produção real, persistir em banco. Por hora, retornamos OK (envs devem ser configuradas no servidor).
  return NextResponse.json({
    ok: true,
    message: 'Configure as variáveis de ambiente no servidor para persistência permanente.',
    received: body,
  })
}
