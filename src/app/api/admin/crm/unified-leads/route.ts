import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import { prisma } from '@/lib/prisma/client'

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') return null
  return session
}

export type UnifiedLead = {
  id: string
  channel: 'INSTAGRAM' | 'WHATSAPP' | 'LANDING'
  name: string | null
  storeName: string | null
  phone: string | null
  score: number
  tier: 'HOT' | 'WARM' | 'COLD'
  status: string
  conversationStatus: string | null
  lastMessage: string | null
  lastContactAt: string | null
  nextFollowUpAt: string | null
  summary: string | null
  nextAction: string
  handoff: boolean
  assignedToUserId: string | null
  assignedToUserName: string | null
  internalNotes: string | null
  createdAt: string
  sourceId: string
  tenantName: string | null
  tenantPlan: string | null
  hasOrder: boolean
  isPaidTraffic: boolean
}

function nextActionForWhatsapp(status: string, attempts: number): string {
  if (status === 'OPTOUT') return 'Encerrado'
  if (status === 'REPLIED') return 'Puxar para fechamento'
  if (status === 'HUMAN_ASSIGNED') return 'Em negociação — dar follow-up'
  if (status === 'FAILED') return 'Validar número e retentar'
  if (attempts >= 4) return 'Ação de recuperação'
  if (status === 'PENDING') return 'Contato D0 imediato'
  return 'Seguir régua D1/D3/D7'
}

function nextActionForInstagram(status: string, tier: string, hasPhone: boolean, hasStoreName: boolean): string {
  if (status === 'OPTOUT') return 'Encerrado'
  if (status === 'QUALIFIED' && hasPhone && hasStoreName) return 'Chamar no WhatsApp agora'
  if (status === 'QUALIFIED' && !hasPhone) return 'Coletar WhatsApp no Direct'
  if (status === 'HUMAN_ASSIGNED') return 'Consultor deve entrar em contato'
  if (tier === 'HOT') return 'Lead quente — chamar no WhatsApp'
  if (tier === 'WARM') return 'Aguardar resposta ou engajar'
  return 'IA atendendo'
}

function nextActionForLanding(status: string, tier: string): string {
  if (status === 'WON') return 'Fechado'
  if (status === 'LOST') return 'Perdido'
  if (status === 'PROPOSAL') return 'Aguardar decisão sobre proposta'
  if (status === 'MEETING') return 'Confirmar reunião agendada'
  if (status === 'QUALIFIED') return 'Enviar proposta'
  if (status === 'CONTACTED') return 'Dar follow-up'
  if (tier === 'HOT') return 'Contato imediato — lead quente'
  return 'Iniciar contato'
}

function urgencyScore(lead: UnifiedLead): number {
  let score = lead.score

  if (lead.handoff) score += 80
  if (lead.tier === 'HOT') score += 60
  if (lead.tier === 'WARM') score += 30

  const staleDays = lead.lastContactAt
    ? (Date.now() - new Date(lead.lastContactAt).getTime()) / 86400000
    : 99
  if (staleDays > 1 && lead.tier !== 'COLD') score += 20
  if (staleDays > 3 && lead.tier === 'HOT') score += 30

  if (lead.nextFollowUpAt) {
    const dueMs = new Date(lead.nextFollowUpAt).getTime() - Date.now()
    if (dueMs < 0) score += 50
    else if (dueMs < 3600000) score += 30
  }

  if (lead.channel === 'WHATSAPP' && lead.status === 'REPLIED') score += 40
  if (lead.channel === 'INSTAGRAM' && lead.conversationStatus === 'HUMAN_ASSIGNED') score += 60
  if (lead.status === 'PENDING') score += 10

  return score
}

export async function GET() {
  const session = await ensureSuperAdmin()
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)

  const [igLeads, waContacts, mktLeads, superAdmins] = await Promise.all([
    (prisma as any).instagramLead.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { updatedAt: 'desc' },
      take: 400,
      select: {
        id: true,
        instagramUserId: true,
        username: true,
        displayName: true,
        storeName: true,
        phone: true,
        status: true,
        leadTier: true,
        score: true,
        summary: true,
        internalNotes: true,
        lastContactAt: true,
        nextFollowUpAt: true,
        createdAt: true,
        conversations: {
          orderBy: { lastMessageAt: 'desc' },
          take: 1,
          select: { id: true, status: true, lastMessageText: true, lastMessageAt: true },
        },
      },
    }),
    (prisma as any).salesOnboardingContact.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { updatedAt: 'desc' },
      take: 400,
      select: {
        id: true,
        tenantId: true,
        phone: true,
        status: true,
        attempts: true,
        welcomeSentAt: true,
        lastAttemptAt: true,
        internalNotes: true,
        lastError: true,
        createdAt: true,
        tenant: {
          select: {
            name: true,
            subscriptionPlan: true,
            onboardingCompleted: true,
            createdAt: true,
          },
        },
        messages: {
          orderBy: { sentAt: 'desc' },
          take: 1,
          select: { message: true, sentAt: true, repliedAt: true, stage: true },
        },
      },
    }),
    (prisma as any).marketingLead.findMany({
      where: { createdAt: { gte: since } },
      orderBy: [{ score: 'desc' }, { createdAt: 'desc' }],
      take: 400,
      select: {
        id: true,
        name: true,
        storeName: true,
        email: true,
        phone: true,
        status: true,
        leadTier: true,
        score: true,
        isPaidTraffic: true,
        internalNotes: true,
        nextFollowUpAt: true,
        lastContactAt: true,
        assignedToUserId: true,
        assignedToUser: { select: { id: true, name: true } },
        createdAt: true,
      },
    }),
    prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', isActive: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const waContactTenantIds = waContacts.map((c: any) => c.tenantId)
  const tenantsWithOrders = waContactTenantIds.length
    ? await prisma.order.findMany({
        where: { tenantId: { in: waContactTenantIds }, status: { not: 'CANCELLED' } },
        select: { tenantId: true },
        distinct: ['tenantId'],
      })
    : []
  const hasOrderSet = new Set(tenantsWithOrders.map((r) => r.tenantId))

  const leads: UnifiedLead[] = []

  for (const ig of igLeads) {
    const conv = ig.conversations?.[0] ?? null
    const handoff =
      conv?.status === 'HUMAN_ASSIGNED' || ig.status === 'HUMAN_ASSIGNED' || ig.status === 'QUALIFIED'
    leads.push({
      id: ig.id,
      channel: 'INSTAGRAM',
      name: ig.displayName || ig.username || null,
      storeName: ig.storeName || null,
      phone: ig.phone || null,
      score: ig.score || 0,
      tier: (ig.leadTier as 'HOT' | 'WARM' | 'COLD') || 'COLD',
      status: ig.status || 'NEW',
      conversationStatus: conv?.status || null,
      lastMessage: conv?.lastMessageText || null,
      lastContactAt: ig.lastContactAt?.toISOString() || null,
      nextFollowUpAt: ig.nextFollowUpAt?.toISOString() || null,
      summary: ig.summary || null,
      nextAction: nextActionForInstagram(ig.status, ig.leadTier, !!ig.phone, !!ig.storeName),
      handoff,
      assignedToUserId: null,
      assignedToUserName: null,
      internalNotes: ig.internalNotes || null,
      createdAt: ig.createdAt.toISOString(),
      sourceId: ig.id,
      tenantName: null,
      tenantPlan: null,
      hasOrder: false,
      isPaidTraffic: false,
    })
  }

  for (const wa of waContacts) {
    const lastMsg = wa.messages?.[0] ?? null
    const handoff = wa.status === 'HUMAN_ASSIGNED' || wa.status === 'REPLIED'
    leads.push({
      id: wa.id,
      channel: 'WHATSAPP',
      name: wa.tenant?.name || null,
      storeName: wa.tenant?.name || null,
      phone: wa.phone || null,
      score: 0,
      tier: handoff ? 'HOT' : wa.status === 'SENT' ? 'WARM' : 'COLD',
      status: wa.status,
      conversationStatus: null,
      lastMessage: lastMsg?.message?.slice(0, 200) || null,
      lastContactAt: wa.lastAttemptAt?.toISOString() || null,
      nextFollowUpAt: null,
      summary: wa.internalNotes || null,
      nextAction: nextActionForWhatsapp(wa.status, wa.attempts || 0),
      handoff,
      assignedToUserId: null,
      assignedToUserName: null,
      internalNotes: wa.internalNotes || null,
      createdAt: wa.createdAt.toISOString(),
      sourceId: wa.id,
      tenantName: wa.tenant?.name || null,
      tenantPlan: wa.tenant?.subscriptionPlan || null,
      hasOrder: hasOrderSet.has(wa.tenantId),
      isPaidTraffic: false,
    })
  }

  for (const mk of mktLeads) {
    leads.push({
      id: mk.id,
      channel: 'LANDING',
      name: mk.name || null,
      storeName: mk.storeName || null,
      phone: mk.phone || null,
      score: mk.score || 0,
      tier: (mk.leadTier as 'HOT' | 'WARM' | 'COLD') || 'COLD',
      status: mk.status || 'NEW',
      conversationStatus: null,
      lastMessage: null,
      lastContactAt: mk.lastContactAt?.toISOString() || null,
      nextFollowUpAt: mk.nextFollowUpAt?.toISOString() || null,
      summary: mk.internalNotes || null,
      nextAction: nextActionForLanding(mk.status, mk.leadTier),
      handoff: ['QUALIFIED', 'MEETING', 'PROPOSAL'].includes(mk.status),
      assignedToUserId: mk.assignedToUserId || null,
      assignedToUserName: mk.assignedToUser?.name || null,
      internalNotes: mk.internalNotes || null,
      createdAt: mk.createdAt.toISOString(),
      sourceId: mk.id,
      tenantName: null,
      tenantPlan: null,
      hasOrder: false,
      isPaidTraffic: mk.isPaidTraffic || false,
    })
  }

  leads.sort((a, b) => urgencyScore(b) - urgencyScore(a))

  const now = new Date()
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)

  const stats = {
    total: leads.length,
    needAction: leads.filter(
      (l) =>
        l.tier === 'HOT' ||
        l.handoff ||
        (l.nextFollowUpAt && new Date(l.nextFollowUpAt) <= todayEnd) ||
        (l.channel === 'WHATSAPP' && l.status === 'REPLIED') ||
        (l.channel === 'INSTAGRAM' && l.conversationStatus === 'HUMAN_ASSIGNED')
    ).length,
    hotLeads: leads.filter((l) => l.tier === 'HOT').length,
    awaitingConsultant: leads.filter(
      (l) => l.handoff && l.status !== 'WON' && l.status !== 'OPTOUT'
    ).length,
    followUpToday: leads.filter(
      (l) =>
        l.nextFollowUpAt && new Date(l.nextFollowUpAt) >= now && new Date(l.nextFollowUpAt) <= todayEnd
    ).length,
    followUpOverdue: leads.filter(
      (l) => l.nextFollowUpAt && new Date(l.nextFollowUpAt) < now && l.status !== 'WON' && l.status !== 'OPTOUT'
    ).length,
    instagramActive: leads.filter(
      (l) => l.channel === 'INSTAGRAM' && l.conversationStatus === 'AI_ACTIVE'
    ).length,
    won: leads.filter((l) => l.status === 'WON').length,
  }

  return NextResponse.json({ leads, stats, owners: superAdmins })
}
