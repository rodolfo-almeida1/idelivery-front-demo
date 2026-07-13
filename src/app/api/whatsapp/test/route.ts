import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'

/**
 * Rota de teste para enviar mensagem WhatsApp
 * Útil para testar a integração com o bot antes de usar em produção
 */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }
    const data = await request.json()

    const { phone, message } = data

    if (!phone || !message) {
      return NextResponse.json(
        { error: 'Telefone e mensagem são obrigatórios' },
        { status: 400 }
      )
    }

    const result = await sendWhatsAppMessage(tenantId, phone, message, {
      type: 'SYSTEM',
    })

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: 'Mensagem enviada com sucesso!',
      })
    } else {
      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Erro ao enviar mensagem',
        },
        { status: 500 }
      )
    }
  } catch (error: any) {
    console.error('Error testing WhatsApp:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao testar WhatsApp' },
      { status: 500 }
    )
  }
}


