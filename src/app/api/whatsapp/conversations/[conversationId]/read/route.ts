import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { markConversationAsRead } from '@/lib/whatsapp/inbox-store'

type Params = { params: Promise<{ conversationId: string }> }

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { conversationId } = await params
    if (!conversationId) {
      return NextResponse.json({ error: 'conversationId é obrigatório' }, { status: 400 })
    }

    await markConversationAsRead(tenantId, conversationId)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[api/whatsapp/conversations/read] error:', error)
    return NextResponse.json({ error: 'Erro ao atualizar conversa' }, { status: 500 })
  }
}

