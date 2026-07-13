import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  getPendingReminders,
  markReminderSent,
  pruneOldEntries,
} from '@/lib/whatsapp/follow-up-store'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import { processPixAbandonedReminders } from '@/lib/whatsapp/pix-abandoned-reminder'
import { processConversationRecovery } from '@/lib/whatsapp/conversation-recovery'
import { reconcilePendingPixPayments } from '@/lib/payments/mercado-pago-reconcile'

const REMINDER_MINUTES = 10
const CRON_SECRET = process.env.CRON_SECRET || process.env.WHATSAPP_REMINDER_SECRET

/** Normaliza telefone para comparação (só dígitos, 55 no início). */
function normalizePhone(phone: string): string {
  let p = String(phone).replace(/\D/g, '')
  if (p.startsWith('0')) p = p.slice(1)
  if (!p.startsWith('55') && p.length >= 10) p = `55${p}`
  return p
}

/**
 * Verifica se este cliente (tenantId + phone) fez algum pedido após o envio do cardápio.
 */
async function hasOrderAfter(tenantId: string, phone: string, afterIso: string): Promise<boolean> {
  const normalized = normalizePhone(phone)
  const after = new Date(afterIso)

  const orders = await prisma.order.findMany({
    where: {
      tenantId,
      createdAt: { gte: after },
      status: { not: 'CANCELLED' },
    },
    select: { customerPhone: true },
    take: 50,
  })

  for (const o of orders) {
    if (!o.customerPhone) continue
    if (normalizePhone(o.customerPhone) === normalized) return true
  }
  return false
}

/**
 * Rota chamada pelo cron (ex.: a cada 5–10 min) para enviar lembretes a quem
 * recebeu o cardápio há 10+ min e ainda não fechou pedido.
 * Protegida por CRON_SECRET ou WHATSAPP_REMINDER_SECRET no header Authorization (Bearer) ou query ?secret=.
 */
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    const token = authHeader?.replace(/^Bearer\s+/i, '') || request.nextUrl.searchParams.get('secret')
    if (CRON_SECRET && token !== CRON_SECRET) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    await pruneOldEntries()
    const pending = await getPendingReminders(REMINDER_MINUTES)
    let sent = 0
    let skipped = 0

    for (const entry of pending) {
      const placedOrder = await hasOrderAfter(entry.tenantId, entry.phone, entry.cardapioSentAt)
      if (placedOrder) {
        skipped++
        await markReminderSent(entry.tenantId, entry.phone).catch(() => {})
        continue
      }

      const tenant = await prisma.tenant.findUnique({
        where: { id: entry.tenantId },
        select: {
          name: true,
          whatsappEnabled: true,
          whatsappBotActive: true,
          whatsappBotToken: true,
          whatsappClientId: true,
          whatsappWebhookUrl: true,
        },
      })
      if (!tenant?.whatsappEnabled || !tenant.whatsappBotToken || tenant.whatsappBotActive === false) {
        skipped++
        continue
      }

      const message = `Oi! 😊 Vi que você deu uma olhada no cardápio da *${tenant.name}*... conseguiu escolher?\n\nSe tiver alguma dúvida ou quiser fechar o pedido, é só falar! Estamos por aqui.`

      const result = await sendWhatsAppMessage(entry.tenantId, entry.phone, message, {
        delay: 0,
        splitLongMessages: false,
      })
      if (result.success) {
        await markReminderSent(entry.tenantId, entry.phone)
        sent++
      }
    }

    const pixAbandoned = await processPixAbandonedReminders()
    const pixReconciled = await reconcilePendingPixPayments()
    const conversationRecovery = await processConversationRecovery()

    return NextResponse.json({
      ok: true,
      pending: pending.length,
      sent,
      skipped,
      pixAbandoned,
      pixReconciled,
      conversationRecovery,
    })
  } catch (error) {
    console.error('[WhatsApp Reminders] Erro:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao enviar lembretes' },
      { status: 500 }
    )
  }
}

/** POST também aceito para cron que usa POST. */
export async function POST(request: NextRequest) {
  return GET(request)
}
