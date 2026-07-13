import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { prisma } from '@/lib/prisma/client'
import { GARCOM_SESSION_COOKIE, verifyGarcomSessionToken } from '@/lib/presencial/garcom-session'
import { readGarcomSessionToken } from '@/lib/presencial/presencial-access'
import {
  getTenantCapabilities,
  isGarcomAppAllowed,
} from '@/lib/subscriptions/tenant-capabilities'
import { waiterTenantApiPayload } from '@/lib/waiter-app/tenant-api-payload'

export async function GET(request: NextRequest) {
  try {
    const raw =
      readGarcomSessionToken(request) ??
      (await cookies()).get(GARCOM_SESSION_COOKIE)?.value
    const session = raw ? verifyGarcomSessionToken(raw) : null
    if (!session) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const waiter = await prisma.presencialWaiter.findFirst({
      where: { id: session.waiterId, tenantId: session.tenantId },
      select: { id: true, name: true, isActive: true },
    })
    const tenant = await prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: {
        slug: true,
        name: true,
        presencialEnabled: true,
        presencialGarcomEnabled: true,
        presencialModoBalcao: true,
        presencialEnviarCozinha: true,
        presencialBarEnabled: true,
        presencialGarcomEnviarBar: true,
        presencialGarcomEnviarCozinha: true,
        presencialGarcomNotificarPainel: true,
        presencialImprimirComanda: true,
        subscriptionTier: true,
        subscriptionBillingCycle: true,
        subscriptionPlan: true,
        subscriptionEnds: true,
      },
    })

    if (!waiter || !tenant?.presencialEnabled || !tenant.presencialGarcomEnabled) {
      return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })
    }

    const caps = await getTenantCapabilities(session.tenantId)
    if (!isGarcomAppAllowed(caps, tenant)) {
      return NextResponse.json(
        {
          error:
            'O app garçom não está incluído no plano atual da loja. Faça upgrade em Meu plano ou fale com o suporte iDelivery.',
          code: 'plan_blocked',
        },
        { status: 403 }
      )
    }

    return NextResponse.json({
      waiter: { id: waiter.id, name: waiter.name, isActive: waiter.isActive },
      tenant: waiterTenantApiPayload(tenant),
      readOnly: !waiter.isActive,
    })
  } catch (e) {
    console.error('[waiter-app me]', e)
    return NextResponse.json({ error: 'Erro' }, { status: 500 })
  }
}
