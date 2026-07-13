import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(_request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const campaign = await prisma.promotionalCampaign.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!campaign) {
      return NextResponse.json({ error: 'Campanha não encontrada' }, { status: 404 })
    }
    if (campaign.status === 'RUNNING') {
      return NextResponse.json(
        { error: 'Não é possível cancelar um disparo em andamento. Aguarde a conclusão.' },
        { status: 400 }
      )
    }
    if (campaign.status === 'COMPLETED' || campaign.status === 'CANCELLED') {
      return NextResponse.json({ error: 'Disparo já finalizado' }, { status: 400 })
    }

    await prisma.promotionalCampaign.update({
      where: { id: campaign.id },
      data: { status: 'CANCELLED' },
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[POST promotional-campaigns/cancel]', e)
    return NextResponse.json({ error: 'Erro ao cancelar disparo' }, { status: 500 })
  }
}
