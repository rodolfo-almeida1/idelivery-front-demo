import { prisma } from '@/lib/prisma/client'

export type WhatsAppMessageDirection = 'IN' | 'OUT'

function normalizeContactPhone(contactId: string): string | null {
  const raw = String(contactId || '')
  /** @lid não é MSISDN — gravar só dígitos do LID quebra busca de pedido por telefone. */
  if (raw.toLowerCase().includes('@lid')) return null
  const base = raw.includes('@') ? raw.split('@')[0]! : raw
  const digits = String(base || '').replace(/\D/g, '')
  if (!digits) return null
  /** IDs internos (@c.us longos) não são telefone BR. */
  if (digits.length > 13) return null
  return digits
}

export async function storeWhatsAppMessage(params: {
  tenantId: string
  contactId: string
  contactName?: string | null
  avatarUrl?: string | null
  direction: WhatsAppMessageDirection
  body: string
  messageType?: string
  status?: string | null
  providerMessageId?: string | null
  createdAt?: Date
}) {
  const messageText = (params.body || '').trim()
  if (!messageText) return null

  const contactPhone = normalizeContactPhone(params.contactId)
  const now = params.createdAt ?? new Date()
  const existingConversation = await prisma.whatsAppConversation.findUnique({
    where: {
      tenantId_contactId: {
        tenantId: params.tenantId,
        contactId: params.contactId,
      },
    },
    select: {
      id: true,
      awaitingResponse: true,
      waitingSince: true,
    },
  })

  const waitingSinceForUpdate =
    params.direction === 'IN'
      ? (existingConversation?.awaitingResponse && existingConversation.waitingSince
        ? existingConversation.waitingSince
        : now)
      : null

  const conversation = existingConversation
    ? await prisma.whatsAppConversation.update({
        where: { id: existingConversation.id },
        data: {
          contactPhone: contactPhone ?? undefined,
          contactName: params.contactName?.trim() || undefined,
          avatarUrl: params.avatarUrl?.trim() || undefined,
          lastMessageText: messageText,
          lastMessageAt: now,
          unreadCount: params.direction === 'IN' ? { increment: 1 } : undefined,
          awaitingResponse: params.direction === 'IN',
          waitingSince: waitingSinceForUpdate,
        },
        select: { id: true },
      })
    : await prisma.whatsAppConversation.create({
        data: {
          tenantId: params.tenantId,
          contactId: params.contactId,
          contactPhone,
          contactName: params.contactName?.trim() || null,
          avatarUrl: params.avatarUrl?.trim() || null,
          lastMessageText: messageText,
          lastMessageAt: now,
          unreadCount: params.direction === 'IN' ? 1 : 0,
          awaitingResponse: params.direction === 'IN',
          waitingSince: params.direction === 'IN' ? now : null,
        },
        select: { id: true },
      })

  return prisma.whatsAppMessage.create({
    data: {
      conversationId: conversation.id,
      tenantId: params.tenantId,
      direction: params.direction,
      providerMessageId: params.providerMessageId?.trim() || null,
      body: messageText,
      messageType: params.messageType ?? 'TEXT',
      status: params.status ?? null,
      createdAt: now,
    },
  })
}

export async function markConversationAsRead(tenantId: string, conversationId: string) {
  return prisma.whatsAppConversation.updateMany({
    where: { id: conversationId, tenantId },
    data: { unreadCount: 0 },
  })
}

