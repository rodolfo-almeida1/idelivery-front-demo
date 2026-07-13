/**
 * GET    /api/whatsapp/campaigns/[id]         → detalhes + destinatários
 * PATCH  /api/whatsapp/campaigns/[id]         → atualiza (só DRAFT)
 * DELETE /api/whatsapp/campaigns/[id]         → cancela
 * POST   /api/whatsapp/campaigns/[id]/start   → disparo imediato (via subpath)
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { dispatchCampaign } from '@/lib/whatsapp/campaign-dispatcher'

type Params = { params: { id: string } }

export async function GET(req: NextRequest, { params }: Params) {
  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const campaign = await prisma.promotionalCampaign.findFirst({
    where: { id: params.id, tenantId },
    include: {
      recipients: {
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { contactId: true, phone: true, status: true, sentAt: true, failReason: true },
      },
    },
  })
  if (!campaign) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  return NextResponse.json(campaign)
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const campaign = await prisma.promotionalCampaign.findFirst({
    where: { id: params.id, tenantId },
  })
  if (!campaign) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  if (campaign.status !== 'DRAFT' && campaign.status !== 'SCHEDULED') {
    return NextResponse.json({ error: 'Só é possível editar campanhas em DRAFT ou SCHEDULED.' }, { status: 400 })
  }

  const body = await req.json()
  const updated = await prisma.promotionalCampaign.update({
    where: { id: params.id },
    data: {
      name: body.name ?? undefined,
      message: body.message ?? undefined,
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
      maxRecipients: body.maxRecipients !== undefined ? Number(body.maxRecipients) : undefined,
      minDaysSinceInteraction: body.minDaysSinceInteraction
        ? Math.max(Number(body.minDaysSinceInteraction), 7)
        : undefined,
      minDaysBetweenPromos: body.minDaysBetweenPromos
        ? Math.max(Number(body.minDaysBetweenPromos), 3)
        : undefined,
    },
  })
  return NextResponse.json(updated)
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const campaign = await prisma.promotionalCampaign.findFirst({
    where: { id: params.id, tenantId },
  })
  if (!campaign) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  if (campaign.status === 'RUNNING') {
    return NextResponse.json({ error: 'Não é possível cancelar uma campanha em andamento.' }, { status: 400 })
  }

  await prisma.promotionalCampaign.update({
    where: { id: params.id },
    data: { status: 'CANCELLED' },
  })
  return NextResponse.json({ ok: true })
}

export async function POST(req: NextRequest, { params }: Params) {
  const url = new URL(req.url)
  if (!url.pathname.endsWith('/start')) {
    return NextResponse.json({ error: 'Endpoint inválido' }, { status: 404 })
  }

  const { session, tenantId } = await getSessionWithTenant(req)
  if (!session?.user || !tenantId) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const campaign = await prisma.promotionalCampaign.findFirst({
    where: { id: params.id, tenantId },
  })
  if (!campaign) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  if (campaign.status === 'RUNNING') {
    return NextResponse.json({ error: 'Campanha já está em andamento.' }, { status: 400 })
  }
  if (campaign.status === 'COMPLETED' || campaign.status === 'CANCELLED') {
    return NextResponse.json({ error: 'Campanha já finalizada.' }, { status: 400 })
  }

  // Disparo assíncrono — não bloqueia o request HTTP
  void dispatchCampaign(campaign.id).catch((e) =>
    console.error('[campaign-dispatcher] erro:', e)
  )

  return NextResponse.json({ ok: true, message: 'Campanha iniciada em segundo plano.' })
}
