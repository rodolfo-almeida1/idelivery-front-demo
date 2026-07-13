import { prisma } from '@/lib/prisma/client'
import { sendWhatsAppMessage } from '@/lib/notifications/whatsapp'
import { getCashbackBalanceByPhone, normalizeCashbackPhone } from '@/lib/cashback/customer-cashback'
import { buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import { formatCurrency } from '@/lib/utils/format'
import { logMarketingDispatch, wasRecentlyContacted } from '@/lib/marketing/dispatch-log'
import { dispatchMessageIntervalMs, sleep } from '@/lib/marketing/disparos-safety'
import { parseMarketingDisparosSettings } from '@/lib/marketing/disparos-types'

export async function runCashbackExpiryReminders(): Promise<{ sent: number; skipped: number }> {
  let sent = 0
  let skipped = 0

  const tenants = await prisma.tenant.findMany({
    where: {
      cashbackEnabled: true,
      cashbackExpiryReminderEnabled: true,
      whatsappEnabled: true,
      whatsappBotActive: true,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      cashbackExpiresInDays: true,
      marketingDisparosSettings: true,
    },
    take: 50,
  })

  const in7days = new Date(Date.now() + 7 * 86400000)

  for (const tenant of tenants) {
    const dispatchSettings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
    const messageIntervalMs = dispatchMessageIntervalMs(dispatchSettings.messageIntervalSeconds)

    const expiring = await prisma.customerCashbackTransaction.findMany({
      where: {
        tenantId: tenant.id,
        type: 'EARNED',
        expiresAt: { lte: in7days, gte: new Date() },
        amount: { gt: 0 },
      },
      select: { phone: true, expiresAt: true },
      distinct: ['phone'],
      take: 30,
    })

    for (const row of expiring) {
      const phone = normalizeCashbackPhone(row.phone)
      const balance = await getCashbackBalanceByPhone(tenant.id, phone)
      if (balance < 1) {
        skipped++
        continue
      }

      const session = await prisma.whatsAppAiSession.findFirst({
        where: { tenantId: tenant.id, contactId: { contains: phone.slice(-11) } },
        select: { contactId: true },
      })
      const contactId = session?.contactId ?? `${phone}@s.whatsapp.net`
      if (await wasRecentlyContacted(tenant.id, contactId, 14)) {
        skipped++
        continue
      }

      const menuUrl = buildMenuUrlWithWhatsAppPhone(tenant.slug, contactId)
      const message =
        `Oi! Seu cashback na *${tenant.name}* (${formatCurrency(balance)}) está perto de vencer. ` +
        `Aproveite antes que expire!\n\n${menuUrl}`

      const result = await sendWhatsAppMessage(tenant.id, phone, message)
      if (result.success) {
        await logMarketingDispatch({
          tenantId: tenant.id,
          kind: 'CASHBACK_EXPIRY',
          contactId,
          phone,
          messageText: message,
          status: 'SENT',
        })
        sent++
      } else {
        skipped++
      }
      await sleep(messageIntervalMs)
    }
  }

  return { sent, skipped }
}
