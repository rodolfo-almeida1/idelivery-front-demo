import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { activateTenantSubscriptionByCycle, type SubscriptionCycle } from '@/lib/subscriptions/activate-plan'
import { getMercadoPagoPayment } from '@/lib/payments/mercado-pago'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'

function normalizeCycle(value: unknown): SubscriptionCycle | null {
  if (value === 'monthly' || value === 'quarterly' || value === 'annual') return value
  return null
}

export async function GET(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const url = new URL(request.url)
    const paymentId = String(url.searchParams.get('paymentId') || '').replace(/\D/g, '')
    const cycle = normalizeCycle(url.searchParams.get('cycle'))
    if (!paymentId || !cycle) {
      return NextResponse.json({ error: 'Parâmetros inválidos' }, { status: 400 })
    }

    const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
    const accessToken = resolveSubscriptionMasterAccessToken(stored)
    if (!accessToken) {
      return NextResponse.json({ error: 'Token de assinatura não configurado' }, { status: 400 })
    }

    const payment = await getMercadoPagoPayment(accessToken, paymentId)
    const status = String(payment?.status || '').toLowerCase()
    const externalReference = String(payment?.external_reference || '')
    const ownsReference = externalReference.startsWith(`subs:${tenantId}:${cycle}:`)

    let activated = false
    if (ownsReference && status === 'approved') {
      const result = await activateTenantSubscriptionByCycle(tenantId, cycle, paymentId)
      activated = !result.skipped
    }

    return NextResponse.json({ ok: true, status, activated })
  } catch (error) {
    console.error('[subscriptions/payment-status] erro:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao verificar pagamento' },
      { status: 500 }
    )
  }
}
