import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { enqueuePrintAssistantJob } from '@/lib/print-assistant/enqueue-job'
import type { EnqueuePrintJobInput } from '@/lib/print-assistant/job-types'

function parseBody(raw: unknown): EnqueuePrintJobInput | null {
  if (!raw || typeof raw !== 'object') return null
  const b = raw as Record<string, unknown>
  const jobType = String(b.jobType ?? '')

  if (jobType === 'order') {
    const orderId = String(b.orderId ?? '').trim()
    const orderNumber = String(b.orderNumber ?? '').trim()
    const target = String(b.target ?? 'merchant')
    const reason = String(b.reason ?? 'manual')
    if (!orderId || !orderNumber) return null
    if (target !== 'merchant' && target !== 'kitchen' && target !== 'both') return null
    if (reason !== 'new_order' && reason !== 'production' && reason !== 'manual') return null
    return { jobType: 'order', orderId, orderNumber, target, reason }
  }

  if (jobType === 'comanda') {
    const comandaId = String(b.comandaId ?? '').trim()
    const comandaType = String(b.comandaType ?? '')
    if (!comandaId) return null
    if (comandaType !== 'conta' && comandaType !== 'cozinha') return null
    const itemIds = Array.isArray(b.itemIds)
      ? b.itemIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : undefined
    const prepStationSlug =
      typeof b.prepStationSlug === 'string' ? b.prepStationSlug : undefined
    return { jobType: 'comanda', comandaId, comandaType, itemIds, prepStationSlug }
  }

  if (jobType === 'day_closing') {
    const closingDate = String(b.closingDate ?? '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(closingDate)) return null
    return { jobType: 'day_closing', closingDate }
  }

  if (jobType === 'prep_station') {
    const comandaId = String(b.comandaId ?? '').trim()
    const prepStationSlug = String(b.prepStationSlug ?? '').trim()
    const itemIds = Array.isArray(b.itemIds)
      ? b.itemIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []
    if (!comandaId || !prepStationSlug || !itemIds.length) return null
    const stationLabel = typeof b.stationLabel === 'string' ? b.stationLabel : undefined
    const orderNumber = typeof b.orderNumber === 'string' ? b.orderNumber : undefined
    return {
      jobType: 'prep_station',
      comandaId,
      prepStationSlug,
      itemIds,
      stationLabel,
      orderNumber,
    }
  }

  if (jobType === 'device_test') {
    const deviceId = String(b.deviceId ?? '').trim()
    const ticketTarget = String(b.ticketTarget ?? 'merchant')
    if (!deviceId) return null
    if (ticketTarget !== 'merchant' && ticketTarget !== 'kitchen') return null
    return { jobType: 'device_test', deviceId, ticketTarget }
  }

  return null
}

/** Enfileira impressão para o Assistente Windows (sessão do painel web). */
export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const input = parseBody(body)
    if (!input) {
      return NextResponse.json({ error: 'Dados de impressão inválidos' }, { status: 400 })
    }

    const { jobId, created } = await enqueuePrintAssistantJob(tenantId, input)
    return NextResponse.json({ ok: true, jobId, created })
  } catch (e) {
    console.error('[POST /api/print-assistant/enqueue]', e)
    return NextResponse.json({ error: 'Erro ao enfileirar impressão' }, { status: 500 })
  }
}
