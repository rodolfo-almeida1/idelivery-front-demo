import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import { activateWhatsAppHumanHandoff } from '@/lib/whatsapp/ai/aiHandler'
import { storeWhatsAppMessage } from '@/lib/whatsapp/inbox-store'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const selectedConversationId = searchParams.get('conversationId')
    const contactIdHint = searchParams.get('contactId')?.trim() || null
    const view = searchParams.get('view') === 'archived' ? 'archived' : 'open'
    const unreadOnly = searchParams.get('unreadOnly') === 'true'
    const sort = searchParams.get('sort') === 'sla' ? 'sla' : 'recent'

    const convSelect = {
      id: true,
      contactId: true,
      contactPhone: true,
      contactName: true,
      avatarUrl: true,
      lastMessageText: true,
      lastMessageAt: true,
      unreadCount: true,
      isArchived: true,
      tags: true,
      awaitingResponse: true,
      waitingSince: true,
    } as const

    const pinnedConversation = contactIdHint
      ? await prisma.whatsAppConversation.findFirst({
          where: { tenantId, contactId: contactIdHint },
          select: convSelect,
        })
      : null

    const conversations = await prisma.whatsAppConversation.findMany({
      where: {
        tenantId,
        isArchived: view === 'archived',
        ...(unreadOnly ? { unreadCount: { gt: 0 } } : {}),
        ...(pinnedConversation ? { id: { not: pinnedConversation.id } } : {}),
      },
      orderBy: [{ lastMessageAt: 'desc' }],
      take: pinnedConversation ? 49 : 50,
      select: convSelect,
    })

    const phones = Array.from(
      new Set(
        [
          ...conversations.map((conversation) => String(conversation.contactPhone || '').replace(/\D/g, '')),
          ...(pinnedConversation ? [String(pinnedConversation.contactPhone || '').replace(/\D/g, '')] : []),
        ].filter((phone) => phone.length >= 8)
      )
    )

    const customersByPhone = phones.length
      ? await prisma.tenantCustomer.findMany({
          where: { tenantId, phone: { in: phones } },
          select: { phone: true, name: true },
        })
      : []

    const customerNameMap = new Map<string, string>()
    for (const customer of customersByPhone) {
      if (customer.name?.trim()) customerNameMap.set(customer.phone, customer.name.trim())
    }

    const conversationsWithNames = conversations.map((conversation) => {
      const normalizedPhone = String(conversation.contactPhone || '').replace(/\D/g, '')
      const fallbackName = customerNameMap.get(normalizedPhone)
      return {
        ...conversation,
        contactName: conversation.contactName || fallbackName || null,
      }
    })

    let sortedConversations = sort === 'sla'
      ? [...conversationsWithNames].sort((a, b) => {
          if (a.awaitingResponse !== b.awaitingResponse) {
            return a.awaitingResponse ? -1 : 1
          }
          if (a.awaitingResponse && b.awaitingResponse) {
            const aWaiting = a.waitingSince ? new Date(a.waitingSince).getTime() : Number.MAX_SAFE_INTEGER
            const bWaiting = b.waitingSince ? new Date(b.waitingSince).getTime() : Number.MAX_SAFE_INTEGER
            if (aWaiting !== bWaiting) return aWaiting - bWaiting
          }
          return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
        })
      : conversationsWithNames

    if (pinnedConversation) {
      const pinnedNorm = String(pinnedConversation.contactPhone || '').replace(/\D/g, '')
      const pinnedName =
        pinnedConversation.contactName?.trim() ||
        (pinnedNorm.length >= 8 ? customerNameMap.get(pinnedNorm) : undefined) ||
        null
      const pinnedRow = {
        ...pinnedConversation,
        contactName: pinnedConversation.contactName || pinnedName || null,
      }
      sortedConversations = [pinnedRow, ...sortedConversations.filter((c) => c.id !== pinnedRow.id)].slice(0, 50)
    }

    const activeConversationId =
      pinnedConversation?.id ||
      (selectedConversationId && sortedConversations.some((c) => c.id === selectedConversationId)
        ? selectedConversationId
        : sortedConversations[0]?.id)

    const messages = activeConversationId
      ? await prisma.whatsAppMessage.findMany({
          where: { tenantId, conversationId: activeConversationId },
          orderBy: { createdAt: 'asc' },
          take: 150,
          select: {
            id: true,
            direction: true,
            body: true,
            messageType: true,
            status: true,
            createdAt: true,
          },
        })
      : []

    return NextResponse.json({
      conversations: sortedConversations,
      selectedConversationId: activeConversationId ?? null,
      messages,
    })
  } catch (error) {
    console.error('[api/whatsapp/conversations] GET error:', error)
    return NextResponse.json({ error: 'Erro ao buscar conversas' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const conversationId = String(body?.conversationId || '').trim()
    const rawMessage = String(body?.message || '').trim()

    if (!conversationId || !rawMessage) {
      return NextResponse.json({ error: 'conversationId e message são obrigatórios' }, { status: 400 })
    }

    const conversation = await prisma.whatsAppConversation.findFirst({
      where: { id: conversationId, tenantId },
      select: { id: true, contactId: true, contactName: true, avatarUrl: true },
    })

    if (!conversation) {
      return NextResponse.json({ error: 'Conversa não encontrada' }, { status: 404 })
    }

    const sent = await sendWhatsAppMessage(tenantId, conversation.contactId, rawMessage, {
      delay: 0,
      splitLongMessages: false,
      bypassBotPause: true,
    })

    if (!sent.success) {
      return NextResponse.json(
        { error: sent.error || 'Falha ao enviar mensagem no WhatsApp' },
        { status: 500 }
      )
    }

    const message = await storeWhatsAppMessage({
      tenantId,
      contactId: conversation.contactId,
      contactName: conversation.contactName,
      avatarUrl: conversation.avatarUrl,
      direction: 'OUT',
      body: rawMessage,
      messageType: 'TEXT',
      status: 'SENT',
    })

    await activateWhatsAppHumanHandoff(tenantId, conversation.contactId).catch((err) =>
      console.warn('[api/whatsapp/conversations] Falha ao marcar handoff humano:', err)
    )

    return NextResponse.json({ success: true, message })
  } catch (error) {
    console.error('[api/whatsapp/conversations] POST error:', error)
    return NextResponse.json({ error: 'Erro ao enviar mensagem' }, { status: 500 })
  }
}

