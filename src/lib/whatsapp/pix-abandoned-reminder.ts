import { prisma } from '@/lib/prisma/client'
import { URLS } from '@/lib/constants/domains'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import {
  markPixAbandonReminderSent,
  notesIncludePixAbandonReminderSent,
} from '@/lib/payments/pix-internal-notes'

const REMINDER_AFTER_MINUTES = 10
const MAX_ORDER_AGE_HOURS = 24

function buildMessage(params: {
  customerName: string
  orderNumber: string
  tenantName: string
  tenantSlug: string
}): string {
  const first = (params.customerName || 'Cliente').trim().split(/\s+/)[0] || 'Cliente'
  const pedidosUrl = `${URLS.MENU}/${params.tenantSlug}/meus-pedidos`
  return (
    `Opa! 👋 Percebemos que você fez o pedido *${params.orderNumber}* na *${params.tenantName}*, mas o *pagamento PIX ainda não foi concluído*.\n\n` +
    `Aconteceu algo? Se tiver qualquer dúvida ou problema, pode responder aqui que a gente ajuda.\n\n` +
    `Para finalizar o pagamento, acesse seus pedidos e siga as instruções:\n${pedidosUrl}\n\n` +
    `Te esperamos, ${first}! 😊`
  )
}

/**
 * Envia um lembrete (remarketing) para clientes com PIX pendente há 10+ minutos.
 * Idempotente: marca `[PIX_ABANDON_REMINDER_SENT]` em internalNotes.
 */
export async function processPixAbandonedReminders(): Promise<{
  sent: number
  skipped: number
  errors: number
}> {
  const now = Date.now()
  const minCreated = new Date(now - MAX_ORDER_AGE_HOURS * 60 * 60 * 1000)
  const maxCreated = new Date(now - REMINDER_AFTER_MINUTES * 60 * 1000)

  const orders = await prisma.order.findMany({
    where: {
      paymentMethod: 'PIX',
      paymentStatus: 'pending',
      cancelledAt: null,
      customerPhone: { not: null },
      createdAt: {
        gte: minCreated,
        lte: maxCreated,
      },
    },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          whatsappEnabled: true,
          whatsappBotToken: true,
          paymentMode: true,
          manualPixSendKeyViaWhatsApp: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
    take: 80,
  })

  let sent = 0
  let skipped = 0
  let errors = 0

  for (const order of orders) {
    if (order.tenant.paymentMode === 'MANUAL' && order.tenant.manualPixSendKeyViaWhatsApp === false) {
      skipped++
      continue
    }
    if (!order.customerPhone?.trim()) {
      skipped++
      continue
    }
    if (notesIncludePixAbandonReminderSent(order.internalNotes)) {
      skipped++
      continue
    }
    if (!order.tenant.whatsappEnabled || !order.tenant.whatsappBotToken) {
      skipped++
      continue
    }

    const message = buildMessage({
      customerName: order.customerName || '',
      orderNumber: order.orderNumber,
      tenantName: order.tenant.name,
      tenantSlug: order.tenant.slug,
    })

    try {
      const result = await sendWhatsAppMessage(order.tenantId, order.customerPhone, message, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        delay: 0,
        splitLongMessages: true,
      })
      if (result.success) {
        await prisma.order.update({
          where: { id: order.id },
          data: {
            internalNotes: markPixAbandonReminderSent(order.internalNotes),
          },
        })
        sent++
      } else {
        errors++
      }
    } catch {
      errors++
    }
  }

  return { sent, skipped, errors }
}
