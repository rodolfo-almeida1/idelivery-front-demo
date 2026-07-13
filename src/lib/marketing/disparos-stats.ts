import { MarketingDispatchKind } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { buildCustomerBaseSegments } from '@/lib/marketing/segmentation'

const SMART_KINDS: MarketingDispatchKind[] = [
  'SMART_NEW_CUSTOMERS',
  'SMART_FREQUENCY',
  'SMART_INACTIVE_RECOVERY',
]

const KIND_TO_KEY: Record<string, string> = {
  SMART_NEW_CUSTOMERS: 'newCustomers',
  SMART_FREQUENCY: 'frequency',
  SMART_INACTIVE_RECOVERY: 'recovery',
}

const KIND_LABELS: Record<string, string> = {
  newCustomers: 'Novos Clientes',
  frequency: 'Aumento de Frequência',
  recovery: 'Recuperação',
}

export async function getSmartDisparoStats(
  tenantId: string,
  from: Date,
  to: Date
) {
  const logs = await prisma.marketingDispatchLog.findMany({
    where: {
      tenantId,
      kind: { in: SMART_KINDS },
      sentAt: { gte: from, lte: to },
    },
    select: {
      kind: true,
      status: true,
      attributedOrderId: true,
      attributedRevenue: true,
    },
  })

  const metrics = ['newCustomers', 'frequency', 'recovery'].map((key) => {
    const kind = Object.entries(KIND_TO_KEY).find(([, v]) => v === key)?.[0] as MarketingDispatchKind
    const subset = logs.filter((l) => l.kind === kind)
    const sends = subset.filter((l) => l.status === 'SENT').length
    const orders = subset.filter((l) => l.attributedOrderId).length
    const revenue = subset.reduce((s, l) => s + (l.attributedRevenue ?? 0), 0)
    const conversionPct = sends > 0 ? Math.round((orders / sends) * 1000) / 10 : 0
    return {
      key,
      label: KIND_LABELS[key],
      sends,
      orders,
      conversionPct,
      revenue,
    }
  })

  const sentTotal = logs.filter((l) => l.status === 'SENT').length
  const ordersTotal = logs.filter((l) => l.attributedOrderId).length
  const revenueTotal = logs.reduce((s, l) => s + (l.attributedRevenue ?? 0), 0)

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todaySent = await prisma.marketingDispatchLog.count({
    where: { tenantId, status: 'SENT', sentAt: { gte: todayStart } },
  })

  const chartRows = await prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
    SELECT DATE_TRUNC('day', sent_at) as day, COUNT(*)::bigint as count
    FROM marketing_dispatch_logs
    WHERE tenant_id = ${tenantId}
      AND status = 'SENT'
      AND sent_at >= ${from}
      AND sent_at <= ${to}
    GROUP BY 1
    ORDER BY 1
  `.catch(() => [])

  return {
    metrics,
    totals: {
      orders: ordersTotal,
      conversionPct: sentTotal > 0 ? Math.round((ordersTotal / sentTotal) * 1000) / 10 : 0,
      sends: sentTotal,
      revenue: revenueTotal,
      statusToday: todaySent > 0 ? `${todaySent} envio(s) hoje` : 'Nenhuma geração',
    },
    chart: chartRows.map((r) => ({
      day: r.day,
      count: Number(r.count),
    })),
  }
}

export async function getScheduledDisparoStats(tenantId: string, from: Date, to: Date) {
  const campaigns = await prisma.promotionalCampaign.findMany({
    where: {
      tenantId,
      createdAt: { gte: from, lte: to },
    },
    select: {
      id: true,
      name: true,
      status: true,
      sentCount: true,
      scheduledAt: true,
    },
    orderBy: { createdAt: 'desc' },
  })

  const sends = campaigns.reduce((s, c) => s + c.sentCount, 0)
  const logs = await prisma.marketingDispatchLog.findMany({
    where: {
      tenantId,
      kind: 'SCHEDULED',
      sentAt: { gte: from, lte: to },
    },
    select: { attributedOrderId: true, attributedRevenue: true, status: true },
  })
  const orders = logs.filter((l) => l.attributedOrderId).length
  const revenue = logs.reduce((s, l) => s + (l.attributedRevenue ?? 0), 0)

  const campaignsWithStats = await Promise.all(
    campaigns.map(async (c) => {
      const logs = await prisma.marketingDispatchLog.findMany({
        where: {
          tenantId,
          kind: 'SCHEDULED',
          promotionalCampaignId: c.id,
          sentAt: { gte: from, lte: to },
        },
        select: { attributedOrderId: true, attributedRevenue: true, status: true },
      })
      const sendsForCampaign = logs.filter((l) => l.status === 'SENT').length
      const ordersForCampaign = logs.filter((l) => l.attributedOrderId).length
      const revenueForCampaign = logs.reduce((s, l) => s + (l.attributedRevenue ?? 0), 0)
      return {
        ...c,
        sends: sendsForCampaign || c.sentCount,
        orders: ordersForCampaign,
        revenue: revenueForCampaign,
      }
    })
  )

  return {
    summary: {
      campaigns: campaigns.length,
      sends,
      orders,
      conversionPct: sends > 0 ? Math.round((orders / sends) * 1000) / 10 : 0,
      revenue,
    },
    campaigns: campaignsWithStats,
  }
}

export async function getCustomerBaseStats(tenantId: string) {
  const base = await buildCustomerBaseSegments(tenantId)
  const reachableContacts = await prisma.whatsAppConversation.count({ where: { tenantId } })
  const smartNew = base.rows.find((r) => r.segmentation === 'Novos Clientes')?.count ?? 0
  const scheduledReach = base.rows.find((r) => r.segmentation === 'Inativos 14–60 dias')?.count ?? 0
  const recovery = base.rows.find((r) => r.segmentation === 'Recuperação 90+ dias')?.count ?? 0
  return {
    ...base,
    reachableContacts,
    segmentSummary: {
      smartNew,
      scheduledReach,
      recovery,
    },
  }
}
