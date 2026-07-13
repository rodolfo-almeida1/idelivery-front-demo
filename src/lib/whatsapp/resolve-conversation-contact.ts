import { buildBrazilOrderPhoneDigitVariants } from '@/lib/utils/brazil-phone'
import { prisma } from '@/lib/prisma/client'

/**
 * Alinha telefone ou JID ao `contactId` canônico da conversa (tabela WhatsAppConversation).
 * Usado em notificações, memória e vínculo de pedido à sessão de IA.
 */
export async function resolveMemoryContactId(tenantId: string, phoneLike: string): Promise<string> {
  const raw = String(phoneLike || '').trim()
  if (!raw) return raw

  const byExact = await prisma.whatsAppConversation.findUnique({
    where: { tenantId_contactId: { tenantId, contactId: raw } },
    select: { contactId: true },
  })
  if (byExact) return byExact.contactId

  const base = raw.split('@')[0] || raw
  let digits = base.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = digits.slice(1)
  if (!digits.startsWith('55') && digits.length >= 10) digits = `55${digits}`

  const phoneVariants = buildBrazilOrderPhoneDigitVariants(raw)
  if (phoneVariants.length) {
    const byPhone = await prisma.whatsAppConversation.findFirst({
      where: { tenantId, contactPhone: { in: phoneVariants } },
      select: { contactId: true },
    })
    if (byPhone) return byPhone.contactId

    for (const v of phoneVariants) {
      const byDigits = await prisma.whatsAppConversation.findUnique({
        where: { tenantId_contactId: { tenantId, contactId: v } },
        select: { contactId: true },
      })
      if (byDigits) return byDigits.contactId
    }
  } else if (digits) {
    const byDigits = await prisma.whatsAppConversation.findUnique({
      where: { tenantId_contactId: { tenantId, contactId: digits } },
      select: { contactId: true },
    })
    if (byDigits) return byDigits.contactId
  }

  return raw.includes('@') ? raw : digits || raw
}
