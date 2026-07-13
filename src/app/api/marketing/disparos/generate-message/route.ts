import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { generateAndSaveSmartTemplate } from '@/lib/marketing/smart-dispatch-engine'
import { generateDisparoWhatsAppMessage } from '@/lib/marketing/ai-disparo-message'
import { prisma } from '@/lib/prisma/client'
import { buildMenuUrlWithWhatsAppPhone } from '@/lib/utils/brazil-phone'
import type { SmartCampaignKey } from '@/lib/marketing/disparos-types'

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json()
    const campaignKey = body.campaignKey as SmartCampaignKey | 'scheduled'
    const save = body.save !== false

    if (campaignKey === 'scheduled') {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, slug: true, businessType: true },
      })
      if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
      const message = await generateDisparoWhatsAppMessage({
        tenantId,
        storeName: tenant.name,
        businessType: tenant.businessType,
        campaignKey: 'scheduled',
        menuUrl: buildMenuUrlWithWhatsAppPhone(tenant.slug, 'preview'),
        topProducts: [],
      })
      return NextResponse.json({ message })
    }

    const key = campaignKey as SmartCampaignKey
    if (!['newCustomers', 'frequency', 'recovery'].includes(key)) {
      return NextResponse.json({ error: 'Campanha inválida' }, { status: 400 })
    }

    const message = save
      ? await generateAndSaveSmartTemplate(tenantId, key)
      : await generateAndSaveSmartTemplate(tenantId, key)

    return NextResponse.json({ message })
  } catch (e) {
    console.error('[POST generate-message]', e)
    return NextResponse.json({ error: 'Erro ao gerar mensagem com IA' }, { status: 500 })
  }
}
