import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  parseMarketingDisparosSettings,
  type MarketingDisparosSettings,
  type SmartCampaignKey,
} from '@/lib/marketing/disparos-types'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'

async function loadSettings(tenantId: string): Promise<MarketingDisparosSettings> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      marketingDisparosSettings: true,
      whatsappRecoveryEnabled: true,
    },
  })
  const parsed = parseMarketingDisparosSettings(tenant?.marketingDisparosSettings)
  parsed.smart.recovery.enabled = Boolean(tenant?.whatsappRecoveryEnabled)
  return parsed
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth
    const settings = await loadSettings(tenantId)
    return NextResponse.json({ settings })
  } catch (e) {
    console.error('[GET smart-campaigns]', e)
    return NextResponse.json({ error: 'Erro ao carregar campanhas' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

    const body = await request.json()
    const current = await loadSettings(tenantId)
    const next: MarketingDisparosSettings = {
      ...current,
      ...(body.spamControlEnabled !== undefined && {
        spamControlEnabled: Boolean(body.spamControlEnabled),
      }),
      ...(body.spamControlDays !== undefined && {
        spamControlDays: Math.min(30, Math.max(1, Number(body.spamControlDays) || 7)),
      }),
      ...(body.messageIntervalSeconds !== undefined && {
        messageIntervalSeconds: [15, 30, 45].includes(Number(body.messageIntervalSeconds))
          ? (Number(body.messageIntervalSeconds) as 15 | 30 | 45)
          : current.messageIntervalSeconds,
      }),
      smart: { ...current.smart },
    }

    if (body.smart && typeof body.smart === 'object') {
      for (const key of ['newCustomers', 'frequency', 'recovery'] as SmartCampaignKey[]) {
        const patch = body.smart[key] as Record<string, unknown> | undefined
        if (!patch) continue
        next.smart[key] = {
          ...next.smart[key],
          ...(typeof patch.enabled === 'boolean' && { enabled: patch.enabled }),
          ...(patch.couponId !== undefined && {
            couponId: typeof patch.couponId === 'string' ? patch.couponId : null,
          }),
          ...(typeof patch.messageTemplate === 'string' && {
            messageTemplate: patch.messageTemplate,
          }),
          ...(patch.imageUrl !== undefined && {
            imageUrl:
              typeof patch.imageUrl === 'string' && patch.imageUrl.trim() ? patch.imageUrl.trim() : null,
          }),
          ...(typeof patch.inactiveDays === 'number' && {
            inactiveDays: Math.min(365, Math.max(30, patch.inactiveDays)),
          }),
        }
      }
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        marketingDisparosSettings: next,
        whatsappRecoveryEnabled: next.smart.recovery.enabled,
      },
    })

    return NextResponse.json({ settings: next })
  } catch (e) {
    console.error('[PATCH smart-campaigns]', e)
    return NextResponse.json({ error: 'Erro ao salvar' }, { status: 500 })
  }
}
