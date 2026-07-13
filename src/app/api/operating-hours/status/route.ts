import { NextRequest, NextResponse } from 'next/server'
import { checkOperatingHours } from '@/lib/utils/operating-hours'
import { resolveTenant } from '@/lib/tenant/middleware'

/**
 * API pública: retorna se a loja está aberta ou fechada (por slug).
 * Usado pelo cardápio e pelo bot.
 */
export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get('slug')
    if (!slug) {
      return NextResponse.json({ error: 'slug é obrigatório' }, { status: 400 })
    }

    const tenantId = await resolveTenant(slug, false)
    if (!tenantId) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const status = await checkOperatingHours(tenantId)
    return NextResponse.json({
      isOpen: status.isOpen,
      isDeliveryOpen: status.isDeliveryOpen,
      isPickupOpen: status.isPickupOpen,
      message: status.message,
      serviceModeMessage: status.serviceModeMessage,
      nextOpenTime: status.nextOpenTime,
      openTime: status.openTime,
      closeTime: status.closeTime,
    })
  } catch (error) {
    console.error('[operating-hours/status] Erro:', error)
    return NextResponse.json(
      { error: 'Erro ao verificar horário' },
      { status: 500 }
    )
  }
}
