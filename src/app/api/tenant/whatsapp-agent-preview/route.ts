import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { generateWhatsAppAgentPreviewReply } from '@/lib/whatsapp/ai/agent-preview'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const userMessage = String(body.message || '').trim()
    if (!userMessage) {
      return NextResponse.json({ error: 'Digite uma mensagem para testar.' }, { status: 400 })
    }
    if (userMessage.length > 500) {
      return NextResponse.json({ error: 'Mensagem muito longa (máx. 500 caracteres).' }, { status: 400 })
    }

    const result = await generateWhatsAppAgentPreviewReply({ tenantId, userMessage })
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 500 })
    }
    return NextResponse.json({ reply: result.reply })
  } catch (e) {
    console.error('[whatsapp-agent-preview]', e)
    return NextResponse.json({ error: 'Erro ao simular conversa.' }, { status: 500 })
  }
}
