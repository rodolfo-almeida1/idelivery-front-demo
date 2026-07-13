import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { DOMAINS } from '@/lib/constants/domains'

/**
 * Rota para o bot de WhatsApp buscar informações do tenant pelo clientId
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const clientId = searchParams.get('clientId')

    if (!clientId) {
      return NextResponse.json({ error: 'clientId é obrigatório' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findFirst({
      where: { whatsappClientId: clientId },
      select: {
        id: true,
        name: true,
        slug: true,
        whatsappEnabled: true,
        whatsappBotActive: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    // URL base do cardápio (DOMAINS.MENU já normalizado para ASCII)
    const menuBaseUrl = `https://${DOMAINS.MENU}`
    // Webhook deve ser URL pública para o bot conseguir POSTar (nunca localhost)
    const base = process.env.NEXTAUTH_URL || ''
    const appBase = base && !base.includes('localhost') ? base.replace(/\/$/, '') : 'https://painel.idelivery.app'
    const webhookUrl = `${appBase}/api/whatsapp/webhook`

    return NextResponse.json({
      success: true,
      data: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        menuUrl: `${menuBaseUrl}/${tenant.slug}`,
        webhookUrl,
        /** Se false, o bot não deve responder automaticamente (painel ignora inbound). */
        whatsappEnabled: tenant.whatsappEnabled,
        whatsappBotActive: tenant.whatsappBotActive !== false,
      },
    })
  } catch (error: any) {
    console.error('[Tenant Info API] Erro:', error)
    return NextResponse.json(
      { error: error.message || 'Erro interno' },
      { status: 500 }
    )
  }
}
