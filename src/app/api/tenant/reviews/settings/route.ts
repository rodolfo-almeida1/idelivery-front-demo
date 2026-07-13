import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { generateReviewFollowUpMessage } from '@/lib/reviews/review-follow-up-whatsapp'
import { agentDisplayName } from '@/lib/whatsapp/agent-settings'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        reviewWhatsappFollowUpEnabled: true,
        whatsappEnabled: true,
        whatsappBotActive: true,
        whatsappAgentName: true,
        whatsappAgentPersonality: true,
        whatsappEmojiUsage: true,
        brandArticlePreposition: true,
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const agentReady = tenant.whatsappEnabled && tenant.whatsappBotActive !== false
    const preview = generateReviewFollowUpMessage({
      customerName: 'Maria',
      orderNumber: '1234',
      storeName: tenant.name,
      agentName: tenant.whatsappAgentName,
      personality: tenant.whatsappAgentPersonality,
      emojiUsage: tenant.whatsappEmojiUsage,
      brandArticlePreposition: tenant.brandArticlePreposition,
      orderId: 'preview',
    })

    return NextResponse.json({
      reviewWhatsappFollowUpEnabled: tenant.reviewWhatsappFollowUpEnabled,
      whatsappEnabled: tenant.whatsappEnabled,
      whatsappBotActive: tenant.whatsappBotActive !== false,
      agentReady,
      agentName: agentDisplayName(tenant.whatsappAgentName, tenant.name),
      messagePreview: preview,
    })
  } catch (error) {
    console.error('[GET /api/tenant/reviews/settings]', error)
    return NextResponse.json({ error: 'Erro ao carregar configurações.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const enabled = Boolean(body.reviewWhatsappFollowUpEnabled)

    if (enabled) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { whatsappEnabled: true, whatsappBotActive: true },
      })
      if (!tenant?.whatsappEnabled || tenant.whatsappBotActive === false) {
        return NextResponse.json(
          {
            error:
              'Ative o agente do WhatsApp em Atendimento antes de habilitar a pesquisa pós-entrega.',
          },
          { status: 400 }
        )
      }
    }

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: { reviewWhatsappFollowUpEnabled: enabled },
      select: { reviewWhatsappFollowUpEnabled: true },
    })

    return NextResponse.json({ success: true, ...updated })
  } catch (error) {
    console.error('[PATCH /api/tenant/reviews/settings]', error)
    return NextResponse.json({ error: 'Erro ao salvar configurações.' }, { status: 500 })
  }
}
