import { NextRequest, NextResponse } from 'next/server'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import {
  filterByAudienceSegment,
  filterFrequencyBoost,
  filterInactiveRecovery,
  filterNewCustomers,
  listWhatsAppContactsForMarketing,
  type MarketingAudienceSegment,
} from '@/lib/marketing/segmentation'
import type { SmartCampaignKey } from '@/lib/marketing/disparos-types'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

    const key = request.nextUrl.searchParams.get('key') as SmartCampaignKey | null
    const segment = request.nextUrl.searchParams.get('segment') as MarketingAudienceSegment | null
    const inactiveDays = Math.min(
      365,
      Math.max(30, Number(request.nextUrl.searchParams.get('inactiveDays') || 90))
    )

    const contacts = await listWhatsAppContactsForMarketing(tenantId)
    let audience = contacts
    if (segment) {
      audience = filterByAudienceSegment(contacts, segment, inactiveDays)
    } else if (key === 'newCustomers') audience = filterNewCustomers(contacts)
    else if (key === 'frequency') audience = filterFrequencyBoost(contacts)
    else if (key === 'recovery') audience = filterInactiveRecovery(contacts, inactiveDays)

    return NextResponse.json({
      total: audience.length,
      sample: audience.slice(0, 10).map((c) => ({
        customerName: c.customerName,
        orderCount: c.orderCount,
        daysSinceLastOrder: c.daysSinceLastOrder,
      })),
    })
  } catch (e) {
    console.error('[GET disparos/audience]', e)
    return NextResponse.json({ error: 'Erro ao calcular público' }, { status: 500 })
  }
}
