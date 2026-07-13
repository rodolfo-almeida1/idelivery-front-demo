import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

type Params = { params: Promise<{ conversationId: string }> }

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { conversationId } = await params
    const body = await request.json().catch(() => ({}))

    const data: Record<string, unknown> = {}
    if (typeof body?.isArchived === 'boolean') {
      data.isArchived = body.isArchived
    }
    if (Array.isArray(body?.tags)) {
      data.tags = body.tags
        .map((tag: unknown) => String(tag || '').trim())
        .filter(Boolean)
        .slice(0, 6)
    }
    if (typeof body?.contactName === 'string') {
      const name = body.contactName.trim()
      data.contactName = name || null
    }
    if (typeof body?.markUnread === 'boolean') {
      data.unreadCount = body.markUnread ? 1 : 0
      data.awaitingResponse = body.markUnread
      data.waitingSince = body.markUnread ? new Date() : null
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'Nenhuma alteração informada' }, { status: 400 })
    }

    const updated = await prisma.whatsAppConversation.updateMany({
      where: { id: conversationId, tenantId },
      data,
    })

    if (updated.count === 0) {
      return NextResponse.json({ error: 'Conversa não encontrada' }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[api/whatsapp/conversations/:id] PATCH error:', error)
    return NextResponse.json({ error: 'Erro ao atualizar conversa' }, { status: 500 })
  }
}

