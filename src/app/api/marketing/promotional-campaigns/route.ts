import { NextRequest, NextResponse } from 'next/server'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { generateDisparoWhatsAppMessage } from '@/lib/marketing/ai-disparo-message'
import { parseMarketingDisparosSettings } from '@/lib/marketing/disparos-types'
import { buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import {
  normalizeScheduledAudience,
  normalizeScheduledContentMode,
  validateScheduledCampaignInput,
} from '@/lib/marketing/scheduled-campaign-types'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

    const campaigns = await prisma.promotionalCampaign.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    return NextResponse.json({ campaigns })
  } catch (e) {
    console.error('[GET promotional-campaigns]', e)
    return NextResponse.json({ error: 'Erro ao listar disparos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

    const body = await request.json()
    const name = String(body.name || '').trim()
    const contentMode = normalizeScheduledContentMode(body.contentMode)
    const audienceSegment = normalizeScheduledAudience(body.audienceSegment)
    const imageUrl =
      typeof body.imageUrl === 'string' && body.imageUrl.trim() ? body.imageUrl.trim() : null
    let message = String(body.message || '').trim()

    if (!name) {
      return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, slug: true, businessType: true, marketingDisparosSettings: true },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const needsAiMessage =
      (contentMode === 'TEXT' || contentMode === 'IMAGE_TEXT') && (!message || body.generateWithAi)

    if (needsAiMessage) {
      message = await generateDisparoWhatsAppMessage({
        tenantId,
        storeName: tenant.name,
        businessType: tenant.businessType,
        campaignKey: 'scheduled',
        menuUrl: buildMenuUrlWithWhatsAppPhone(tenant.slug, 'preview'),
      })
    }

    const validationError = validateScheduledCampaignInput({ contentMode, message, imageUrl })
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 })
    }

    const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null
    const disparosSettings = parseMarketingDisparosSettings(tenant.marketingDisparosSettings)
    const minDaysBetweenPromos = disparosSettings.spamControlEnabled
      ? disparosSettings.spamControlDays
      : Math.min(30, Math.max(1, Number(body.minDaysBetweenPromos) || 7))

    const campaign = await prisma.promotionalCampaign.create({
      data: {
        tenantId,
        name,
        message: message || '',
        imageUrl,
        contentMode,
        audienceSegment,
        status: scheduledAt ? 'SCHEDULED' : 'DRAFT',
        scheduledAt,
        minDaysBetweenPromos,
      },
    })

    return NextResponse.json({ campaign })
  } catch (e) {
    console.error('[POST promotional-campaigns]', e)
    return NextResponse.json({ error: 'Erro ao criar disparo' }, { status: 500 })
  }
}
