import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import {
  getMercadoPagoPlatformIntegrationsFromDatabase,
  resolvePlatformMasterAccessToken,
  resolveSubscriptionMasterAccessToken,
} from '@/lib/payments/platform-integrations-storage'

type RevenuePeriod = 'day' | 'week' | 'month' | 'custom'

function parseIgnoredPaymentIds(stored: unknown): Set<string> {
  if (!stored || typeof stored !== 'object') return new Set<string>()
  const root = stored as Record<string, unknown>
  const idsRaw = root.ignoreApprovedPaymentIds
  if (!Array.isArray(idsRaw)) return new Set<string>()
  return new Set(
    idsRaw
      .map((v) => String(v || '').trim())
      .filter((v) => v.length > 0)
  )
}

function normalizePeriod(value: unknown): RevenuePeriod {
  if (value === 'day' || value === 'week' || value === 'custom') return value
  return 'month'
}

function parseDate(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function getRange(period: RevenuePeriod, from: Date | null, to: Date | null) {
  const now = new Date()
  if (period === 'custom' && from && to) {
    const start = new Date(from)
    start.setHours(0, 0, 0, 0)
    const end = new Date(to)
    end.setHours(23, 59, 59, 999)
    return { start, end }
  }
  const end = new Date(now)
  const start = new Date(now)
  if (period === 'day') start.setHours(0, 0, 0, 0)
  else if (period === 'week') start.setDate(start.getDate() - 7)
  else start.setDate(start.getDate() - 30)
  return { start, end }
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Nao autorizado' }, { status: 401 })
  }

  const url = new URL(request.url)
  const period = normalizePeriod(url.searchParams.get('period'))
  const from = parseDate(url.searchParams.get('from'))
  const to = parseDate(url.searchParams.get('to'))
  const { start, end } = getRange(period, from, to)

  const stored = await getMercadoPagoPlatformIntegrationsFromDatabase()
  const ignoredPaymentIds = parseIgnoredPaymentIds(stored)
  const token =
    resolveSubscriptionMasterAccessToken(stored) || resolvePlatformMasterAccessToken(stored)
  if (!token) {
    return NextResponse.json({ total: 0, count: 0, period, start, end })
  }

  try {
    const response = await fetch(
      'https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=200',
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    )
    if (!response.ok) {
      return NextResponse.json({ total: 0, count: 0, period, start, end })
    }
    const json = await response.json().catch(() => ({}))
    const results: any[] = Array.isArray(json?.results) ? json.results : []

    let total = 0
    let count = 0
    for (const item of results) {
      if (String(item?.status || '').toLowerCase() !== 'approved') continue
      const paymentId = String(item?.id || '').trim()
      if (paymentId && ignoredPaymentIds.has(paymentId)) continue
      const extRef = String(item?.external_reference || '')
      if (!extRef.startsWith('subs:') && !extRef.startsWith('subs-first:') && !extRef.startsWith('subs-rec:')) continue
      const amount = Number(item?.transaction_amount || 0)
      if (!Number.isFinite(amount) || amount <= 0) continue
      const createdAt = new Date(item?.date_created || 0)
      if (Number.isNaN(createdAt.getTime())) continue
      if (createdAt < start || createdAt > end) continue
      total += amount
      count += 1
    }

    return NextResponse.json({
      total,
      count,
      period,
      start: start.toISOString(),
      end: end.toISOString(),
    })
  } catch {
    return NextResponse.json({ total: 0, count: 0, period, start, end })
  }
}

