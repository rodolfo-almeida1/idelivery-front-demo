/**
 * GET  /api/whatsapp/campaigns        → lista campanhas do tenant
 * POST /api/whatsapp/campaigns        → cria nova campanha (status DRAFT)
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { randomUUID } from 'crypto'

export async function GET(req: NextRequest) {
  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const campaigns = await prisma.promotionalCampaign.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      message: true,
      status: true,
      scheduledAt: true,
      sentCount: true,
      failedCount: true,
      maxRecipients: true,
      minDaysSinceInteraction: true,
      minDaysBetweenPromos: true,
      createdAt: true,
    },
  })
  return NextResponse.json(campaigns)
}

export async function POST(req: NextRequest) {
  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const body = await req.json()
  const { name, message, scheduledAt, maxRecipients, minDaysSinceInteraction, minDaysBetweenPromos } = body

  if (!name?.trim() || !message?.trim()) {
    return NextResponse.json({ error: 'name e message são obrigatórios.' }, { status: 400 })
  }

  // Segurança: nunca criar campanha que envie para todo mundo sem filtro temporal
  const safeDaysSinceInteraction = Math.max(Number(minDaysSinceInteraction ?? 30), 7)
  const safeDaysBetweenPromos = Math.max(Number(minDaysBetweenPromos ?? 7), 3)

  const campaign = await prisma.promotionalCampaign.create({
    data: {
      id: randomUUID(),
      tenantId,
      name: name.trim(),
      message: message.trim(),
      status: scheduledAt ? 'SCHEDULED' : 'DRAFT',
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      maxRecipients: maxRecipients ? Number(maxRecipients) : null,
      minDaysSinceInteraction: safeDaysSinceInteraction,
      minDaysBetweenPromos: safeDaysBetweenPromos,
    },
  })
  return NextResponse.json(campaign, { status: 201 })
}
