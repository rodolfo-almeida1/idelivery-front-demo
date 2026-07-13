import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export type SegmentContact = {
  contactId: string
  phone: string
  customerName: string | null
  orderCount: number
  lastOrderAt: Date | null
  daysSinceLastOrder: number | null
}

function daysSince(date: Date | null, now: Date): number | null {
  if (!date) return null
  return Math.floor((now.getTime() - date.getTime()) / (86400000))
}

async function orderStatsByPhone(tenantId: string): Promise<Map<string, { count: number; lastAt: Date }>> {
  const grouped = await prisma.order.groupBy({
    by: ['customerPhone'],
    where: {
      tenantId,
      status: { not: 'CANCELLED' },
      customerPhone: { not: null },
    },
    _count: { id: true },
    _max: { createdAt: true },
  })
  const map = new Map<string, { count: number; lastAt: Date }>()
  for (const g of grouped) {
    if (!g.customerPhone) continue
    const phone = normalizeDigits(g.customerPhone)
    if (phone.length < 10) continue
    map.set(phone, {
      count: g._count.id,
      lastAt: g._max.createdAt!,
    })
  }
  return map
}

export async function listWhatsAppContactsForMarketing(
  tenantId: string,
  limit = 500
): Promise<SegmentContact[]> {
  const [sessions, orderMap] = await Promise.all([
    prisma.whatsAppAiSession.findMany({
      where: { tenantId },
      select: { contactId: true, lastUserMessageAt: true },
      orderBy: { lastUserMessageAt: 'desc' },
      take: limit,
    }),
    orderStatsByPhone(tenantId),
  ])

  const memories = await prisma.whatsAppCustomerMemory.findMany({
    where: { tenantId },
    select: { contactId: true, pushName: true, phone: true, optedOutPromo: true },
  })
  const memByContact = new Map(memories.map((m) => [m.contactId, m]))

  const now = new Date()
  const out: SegmentContact[] = []
  const seen = new Set<string>()

  for (const s of sessions) {
    if (seen.has(s.contactId)) continue
    seen.add(s.contactId)
    const mem = memByContact.get(s.contactId)
    if (mem?.optedOutPromo) continue
    const phone = normalizeDigits(mem?.phone || s.contactId.replace(/@[a-z.]+$/i, ''))
    if (phone.length < 10) continue
    const orders = orderMap.get(phone)
    out.push({
      contactId: s.contactId,
      phone,
      customerName: mem?.pushName ?? null,
      orderCount: orders?.count ?? 0,
      lastOrderAt: orders?.lastAt ?? null,
      daysSinceLastOrder: daysSince(orders?.lastAt ?? null, now),
    })
  }
  return out
}

export function filterNewCustomers(contacts: SegmentContact[]): SegmentContact[] {
  return contacts.filter((c) => c.orderCount === 0)
}

export function filterReturningCustomers(contacts: SegmentContact[]): SegmentContact[] {
  return contacts.filter((c) => c.orderCount >= 1)
}

export type MarketingAudienceSegment = 'ALL' | 'NEW' | 'RETURNING' | 'INACTIVE' | 'FREQUENCY'

export function filterByAudienceSegment(
  contacts: SegmentContact[],
  segment: MarketingAudienceSegment,
  inactiveDays = 90
): SegmentContact[] {
  switch (segment) {
    case 'NEW':
      return filterNewCustomers(contacts)
    case 'RETURNING':
      return filterReturningCustomers(contacts)
    case 'FREQUENCY':
      return filterFrequencyBoost(contacts)
    case 'INACTIVE':
      return filterInactiveRecovery(contacts, inactiveDays)
    default:
      return contacts
  }
}

export function filterFrequencyBoost(contacts: SegmentContact[]): SegmentContact[] {
  return contacts.filter(
    (c) =>
      c.orderCount >= 1 &&
      c.daysSinceLastOrder != null &&
      c.daysSinceLastOrder >= 14 &&
      c.daysSinceLastOrder < 60
  )
}

export function filterInactiveRecovery(
  contacts: SegmentContact[],
  inactiveDays: number
): SegmentContact[] {
  return contacts.filter(
    (c) => c.daysSinceLastOrder != null && c.daysSinceLastOrder >= inactiveDays
  )
}

export async function buildCustomerBaseSegments(tenantId: string) {
  const contacts = await listWhatsAppContactsForMarketing(tenantId, 2000)
  const total = contacts.length
  const newCount = filterNewCustomers(contacts).length
  const curious = filterFrequencyBoost(contacts).length
  const recovery = filterInactiveRecovery(contacts, 90).length

  return {
    totalCustomers: total,
    rows: [
      {
        type: 'Inteligente',
        segmentation: 'Novos Clientes',
        count: newCount,
        pct: total ? ((newCount / total) * 100).toFixed(1) : '0.0',
      },
      {
        type: 'Programado',
        segmentation: 'Inativos 14–60 dias',
        count: curious,
        pct: total ? ((curious / total) * 100).toFixed(1) : '0.0',
      },
      {
        type: 'Inteligente',
        segmentation: 'Recuperação 90+ dias',
        count: recovery,
        pct: total ? ((recovery / total) * 100).toFixed(1) : '0.0',
      },
    ],
  }
}
