import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import {
  studioDisposableGenerations,
  studioRemainingFreeGenerations,
} from '@/lib/studio/wallet'
import { STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME } from '@/lib/studio/constants'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        studioImageCredits: true,
        studioFreeGenerationsConsumed: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    const freeConsumed = tenant.studioFreeGenerationsConsumed
    const credits = tenant.studioImageCredits
    const remainingFree = studioRemainingFreeGenerations(freeConsumed)
    const disposable = studioDisposableGenerations(freeConsumed, credits)

    return NextResponse.json({
      freeLifetimeLimit: STUDIO_FREE_IMAGE_GENERATIONS_LIFETIME,
      freeConsumed,
      remainingFree,
      purchasedCredits: credits,
      disposable,
    })
  } catch (e) {
    console.error('[studio/wallet GET]', e)
    return NextResponse.json({ error: 'Erro ao carregar carteira Studio' }, { status: 500 })
  }
}
