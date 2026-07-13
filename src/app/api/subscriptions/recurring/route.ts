import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'

type MercadoPagoPreapproval = {
  id?: string
  status?: string
  reason?: string
  payer_email?: string
  external_reference?: string
  next_payment_date?: string
  auto_recurring?: {
    transaction_amount?: number
    frequency?: number
    frequency_type?: string
    currency_id?: string
  }
}

type MercadoPagoPayment = {
  id?: string | number
  status?: string
  transaction_amount?: number
  date_created?: string
  description?: string
  payment_method_id?: string
  external_reference?: string
}

function pickTenantRecurring(tenantId: string, items: MercadoPagoPreapproval[]): MercadoPagoPreapproval | null {
  const match = items.find((item) =>
    String(item?.external_reference || '').startsWith(`subs-rec:${tenantId}:`)
  )
  return match || null
}

async function getTokenOrThrow() {
  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  const token = resolveSubscriptionMasterAccessToken(stored)
  if (!token) throw new Error('Token de assinatura não configurado')
  return token
}

async function fetchPreapprovalsByStatus(accessToken: string, status: string) {
  const response = await fetch(
    `https://api.mercadopago.com/preapproval/search?status=${encodeURIComponent(status)}&limit=50`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    }
  )
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    throw new Error(`Falha ao consultar recorrências (${response.status}): ${raw.slice(0, 200)}`)
  }
  const data = await response.json().catch(() => ({}))
  const results = Array.isArray(data?.results) ? (data.results as MercadoPagoPreapproval[]) : []
  return results
}

async function resolveTenantPreapproval(accessToken: string, tenantId: string) {
  const statuses = ['authorized', 'pending', 'paused']
  for (const status of statuses) {
    const list = await fetchPreapprovalsByStatus(accessToken, status)
    const match = pickTenantRecurring(tenantId, list)
    if (match?.id) return match
  }
  return null
}

async function fetchTenantStatement(accessToken: string, tenantId: string) {
  const response = await fetch(
    'https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=100',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    }
  )
  if (!response.ok) {
    const raw = await response.text().catch(() => '')
    throw new Error(`Falha ao consultar extrato (${response.status}): ${raw.slice(0, 200)}`)
  }
  const data = await response.json().catch(() => ({}))
  const results = Array.isArray(data?.results) ? (data.results as MercadoPagoPayment[]) : []
  const tenantPayments = results.filter((item) =>
    String(item?.external_reference || '').startsWith(`subs-first:${tenantId}:`)
  )

  const approved = tenantPayments.filter((item) => String(item?.status || '').toLowerCase() === 'approved')
  const totalPaid = approved.reduce((sum, item) => sum + Number(item?.transaction_amount || 0), 0)

  return {
    totalPaid,
    approvedCount: approved.length,
    items: tenantPayments.slice(0, 12).map((item) => ({
      id: item?.id ? String(item.id) : null,
      status: String(item?.status || '').toLowerCase() || null,
      amount: Number(item?.transaction_amount || 0),
      dateCreated: item?.date_created || null,
      description: item?.description || null,
      paymentMethodId: item?.payment_method_id || null,
    })),
  }
}

export async function GET(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const accessToken = await getTokenOrThrow()
    const [recurring, statement] = await Promise.all([
      resolveTenantPreapproval(accessToken, tenantId),
      fetchTenantStatement(accessToken, tenantId),
    ])
    if (!recurring) {
      return NextResponse.json({ ok: true, recurring: null, statement })
    }

    return NextResponse.json({
      ok: true,
      recurring: {
        id: recurring.id || null,
        status: recurring.status || null,
        reason: recurring.reason || null,
        payerEmail: recurring.payer_email || null,
        nextPaymentDate: recurring.next_payment_date || null,
        amount: recurring.auto_recurring?.transaction_amount ?? null,
        currency: recurring.auto_recurring?.currency_id || 'BRL',
        frequency: recurring.auto_recurring?.frequency ?? null,
        frequencyType: recurring.auto_recurring?.frequency_type || null,
      },
      statement,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao carregar recorrência' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const accessToken = await getTokenOrThrow()
    const recurring = await resolveTenantPreapproval(accessToken, tenantId)
    if (!recurring?.id) {
      return NextResponse.json({ error: 'Nenhuma recorrência ativa encontrada.' }, { status: 404 })
    }

    const response = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(recurring.id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
      cache: 'no-store',
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message =
        typeof data?.message === 'string'
          ? data.message
          : `Falha ao cancelar recorrência (${response.status})`
      return NextResponse.json({ error: message }, { status: 400 })
    }

    return NextResponse.json({
      ok: true,
      cancelledId: recurring.id,
      status: String(data?.status || 'cancelled').toLowerCase(),
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao cancelar recorrência' },
      { status: 500 }
    )
  }
}
