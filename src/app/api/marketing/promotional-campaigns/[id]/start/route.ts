import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { dispatchCampaign } from '@/lib/whatsapp/campaign-dispatcher'
import { isWithinSendWindow } from '@/lib/marketing/disparos-safety'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const campaign = await prisma.promotionalCampaign.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!campaign) {
      return NextResponse.json({ error: 'Campanha não encontrada' }, { status: 404 })
    }
    if (campaign.status === 'RUNNING') {
      return NextResponse.json({ error: 'Disparo já em andamento' }, { status: 400 })
    }
    if (campaign.status === 'COMPLETED' || campaign.status === 'CANCELLED') {
      return NextResponse.json({ error: 'Disparo já finalizado' }, { status: 400 })
    }
    if (!isWithinSendWindow()) {
      return NextResponse.json(
        {
          error:
            'Disparos permitidos apenas entre 9h e 20h (horário de Brasília), para proteger seu número.',
        },
        { status: 400 }
      )
    }

    void dispatchCampaign(campaign.id).catch((e) =>
      console.error('[promotional-campaigns/start]', e)
    )

    return NextResponse.json({
      ok: true,
      message: 'Disparo iniciado em segundo plano. Acompanhe os envios nas estatísticas.',
    })
  } catch (e) {
    console.error('[POST promotional-campaigns/start]', e)
    return NextResponse.json({ error: 'Erro ao iniciar disparo' }, { status: 500 })
  }
}
