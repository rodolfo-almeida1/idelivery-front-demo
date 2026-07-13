import type { MarketingDispatchKind } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'

export async function logMarketingDispatch(input: {
  tenantId: string
  kind: MarketingDispatchKind
  smartKey?: string | null
  promotionalCampaignId?: string | null
  contactId: string
  phone?: string | null
  messageText: string
  couponCode?: string | null
  status: 'SENT' | 'SKIPPED' | 'FAILED'
  skipReason?: string | null
}) {
  return prisma.marketingDispatchLog.create({
    data: {
      tenantId: input.tenantId,
      kind: input.kind,
      smartKey: input.smartKey ?? null,
      promotionalCampaignId: input.promotionalCampaignId ?? null,
      contactId: input.contactId,
      phone: input.phone ?? null,
      messageText: input.messageText,
      couponCode: input.couponCode ?? null,
      status: input.status,
      skipReason: input.skipReason ?? null,
      sentAt: input.status === 'SENT' ? new Date() : null,
    },
  })
}

export async function wasRecentlyContacted(
  tenantId: string,
  contactId: string,
  minDays: number
): Promise<boolean> {
  const since = new Date(Date.now() - minDays * 86400000)
  const recent = await prisma.marketingDispatchLog.findFirst({
    where: {
      tenantId,
      contactId,
      status: 'SENT',
      sentAt: { gte: since },
    },
    select: { id: true },
  })
  return Boolean(recent)
}

export async function attributeOrderToMarketingDispatch(
  tenantId: string,
  orderId: string,
  opts: {
    couponCode?: string | null
    customerPhone?: string | null
    revenue: number
  }
): Promise<void> {
  const since = new Date(Date.now() - 14 * 86400000)
  const baseWhere = {
    tenantId,
    status: 'SENT' as const,
    sentAt: { gte: since },
    attributedOrderId: null,
  }

  const code = opts.couponCode?.trim().toUpperCase()
  if (code) {
    const byCoupon = await prisma.marketingDispatchLog.findFirst({
      where: { ...baseWhere, couponCode: code },
      orderBy: { sentAt: 'desc' },
    })
    if (byCoupon) {
      await prisma.marketingDispatchLog.update({
        where: { id: byCoupon.id },
        data: { attributedOrderId: orderId, attributedRevenue: opts.revenue },
      })
      return
    }
  }

  const phoneDigits = String(opts.customerPhone || '').replace(/\D/g, '')
  const phoneTail = phoneDigits.length >= 10 ? phoneDigits.slice(-11) : ''
  if (!phoneTail) return

  const byPhone = await prisma.marketingDispatchLog.findFirst({
    where: {
      ...baseWhere,
      OR: [
        { phone: { contains: phoneTail } },
        { contactId: { contains: phoneTail } },
      ],
    },
    orderBy: { sentAt: 'desc' },
  })
  if (!byPhone) return

  await prisma.marketingDispatchLog.update({
    where: { id: byPhone.id },
    data: { attributedOrderId: orderId, attributedRevenue: opts.revenue },
  })
}
