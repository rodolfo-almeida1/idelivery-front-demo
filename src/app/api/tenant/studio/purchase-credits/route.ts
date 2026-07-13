import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import {
  buildStudioCreditsExternalReference,
  createMercadoPagoStudioCreditsPreference,
  isStudioCreditPackId,
  packsForTenantApi,
  STUDIO_CREDIT_PACKS,
} from '@/lib/studio/credit-packs'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolvePlatformMasterAccessToken,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'

/** Lista pacotes públicos Studio (somente valores exibidos; cobrança validada nos packs servidor). */
export async function GET() {
  try {
    return NextResponse.json({ packs: packsForTenantApi() })
  } catch (e) {
    console.error('[studio/purchase-credits GET]', e)
    return NextResponse.json({ error: 'Erro ao listar pacotes' }, { status: 500 })
  }
}

async function resolveCreditsCheckoutAccessToken(): Promise<string | null> {
  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  return (
    resolveSubscriptionMasterAccessToken(stored) || resolvePlatformMasterAccessToken(stored)
  )
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'studioAi')
    if (auth instanceof Response) return auth
    const { tenantId, session } = auth

const body = await request.json().catch(() => ({}))
    const packIdRaw = (body as { packId?: unknown }).packId
    if (!isStudioCreditPackId(packIdRaw)) {
      return NextResponse.json({ error: 'Pacote inválido' }, { status: 400 })
    }

    const accessToken = await resolveCreditsCheckoutAccessToken()
    if (!accessToken) {
      return NextResponse.json(
        {
          error:
            'Pagamento indisponível: configure o token Mercado Pago da plataforma (assinaturas ou pedidos) em Integrações.',
        },
        { status: 400 }
      )
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, email: true },
    })
    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const pack = STUDIO_CREDIT_PACKS[packIdRaw]
    const nonce = randomUUID()
    const externalReference = buildStudioCreditsExternalReference({
      tenantId,
      packId: packIdRaw,
      nonce,
    })

    const pref = await createMercadoPagoStudioCreditsPreference({
      accessToken,
      tenantId,
      tenantName: tenant.name,
      payerEmail: session.user.email || tenant.email || null,
      payerName: session.user.name || tenant.name || null,
      externalReference,
      pack,
    })

    const checkoutUrl =
      (typeof pref?.init_point === 'string' && pref.init_point) ||
      (typeof pref?.sandbox_init_point === 'string' && pref.sandbox_init_point) ||
      null

    if (!checkoutUrl) {
      return NextResponse.json({ error: 'Checkout sem URL — tente novamente.' }, { status: 502 })
    }

    return NextResponse.json({ checkoutUrl, packId: pack.id, credits: pack.credits })
  } catch (e) {
    console.error('[studio/purchase-credits POST]', e)
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message.slice(0, 400) : 'Erro ao iniciar pagamento',
      },
      { status: 500 }
    )
  }
}
