import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { runSmartCampaignForTenant } from '@/lib/marketing/smart-dispatch-engine'
import type { SmartCampaignKey } from '@/lib/marketing/disparos-types'
import { isWithinSendWindow } from '@/lib/marketing/disparos-safety'

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

if (!isWithinSendWindow()) {
      return NextResponse.json(
        {
          error:
            'Disparos permitidos apenas entre 9h e 20h (horário de Brasília), para proteger seu número.',
        },
        { status: 400 }
      )
    }

    const body = await request.json()
    const key = body.campaignKey as SmartCampaignKey
    if (!['newCustomers', 'frequency', 'recovery'].includes(key)) {
      return NextResponse.json({ error: 'Campanha inválida' }, { status: 400 })
    }

    const result = await runSmartCampaignForTenant(tenantId, key, { maxSends: 20 })
    return NextResponse.json({ ok: true, ...result })
  } catch (e) {
    console.error('[POST smart-campaigns/run]', e)
    return NextResponse.json({ error: 'Erro ao executar campanha' }, { status: 500 })
  }
}
