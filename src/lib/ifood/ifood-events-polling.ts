import {
  acknowledgeIfoodEvents,
  pollIfoodEvents,
} from '@/lib/ifood/events-api'
import { fetchIfoodMerchantStatus } from '@/lib/ifood/merchant-status-api'
import { getValidIfoodAccessTokenForIntegration } from '@/lib/ifood/ifood-access-token'
import { persistIfoodPollRawItems } from '@/lib/ifood/persist-ifood-event'
import { processIfoodOfficialEvent } from '@/lib/ifood/process-ifood-official-event'
import { prisma } from '@/lib/prisma/client'

export type IfoodPollingTickStats = {
  integrations: number
  polled: number
  eventsReceived: number
  eventsAcked: number
  errors: string[]
}

export type IfoodIntegrationPollTarget = {
  id: string
  tenantId: string
  merchantId: string
  autoAcceptOrders: boolean
}

export type IfoodIntegrationPollResult = {
  polled: boolean
  eventsReceived: number
  eventsAcked: number
  processedEventIds: string[]
  errors: string[]
}

function eventIdsFromRawItems(rawItems: unknown[]): string[] {
  return rawItems
    .map((row) => {
      if (row !== null && typeof row === 'object' && !Array.isArray(row)) {
        const id = (row as Record<string, unknown>).id
        return id == null ? '' : String(id).trim()
      }
      return ''
    })
    .filter(Boolean)
}

/**
 * Um ciclo GET :polling → persistir → ACK → processar para uma loja.
 * Firefly Audit (homologação POLLING): o ACK precisa vir após GET :polling, não só webhook.
 */
export async function runIfoodEventsPollingForIntegration(
  integ: IfoodIntegrationPollTarget
): Promise<IfoodIntegrationPollResult> {
  const result: IfoodIntegrationPollResult = {
    polled: false,
    eventsReceived: 0,
    eventsAcked: 0,
    processedEventIds: [],
    errors: [],
  }

  const merchantId = integ.merchantId.trim()
  if (!merchantId) return result

  const token = await getValidIfoodAccessTokenForIntegration(integ.id)
  if (!token) {
    result.errors.push(`tenant ${integ.tenantId}: sem token OAuth`)
    return result
  }

  const poll = await pollIfoodEvents(token, merchantId)
  result.polled = true

  // Heartbeat + status da loja (homologação Etapa 1 / Firefly)
  void fetchIfoodMerchantStatus(token, merchantId).catch(() => {})

  if (poll.error && poll.status !== 204) {
    result.errors.push(`merchant ${merchantId}: poll HTTP ${poll.status} ${poll.error}`)
    return result
  }

  console.log('[ifood:polling] GET :polling', {
    merchantId,
    httpStatus: poll.status,
    rawCount: poll.rawItems.length,
  })

  const ackIds = eventIdsFromRawItems(poll.rawItems)
  if (ackIds.length === 0) return result

  result.eventsReceived = ackIds.length

  // Firefly Audit mede o tempo entre GET :polling e POST acknowledgment — ACK antes de persistir.
  const ack = await acknowledgeIfoodEvents(token, ackIds, {
    merchantId,
    rawItems: poll.rawItems,
  })

  void persistIfoodPollRawItems({ integrationId: integ.id, rawItems: poll.rawItems }).catch((e) => {
    result.errors.push(
      `merchant ${merchantId}: persist ${e instanceof Error ? e.message : 'failed'}`
    )
    console.warn('[ifood:polling] persist assíncrono falhou', merchantId, e)
  })
  if (ack.ok) {
    result.eventsAcked = ackIds.length
    console.log('[ifood:polling] ack ok', {
      merchantId,
      count: ackIds.length,
      eventIds: ackIds.slice(0, 8),
      status: ack.status,
    })
  } else {
    result.errors.push(`merchant ${merchantId}: ack HTTP ${ack.status} ${ack.error ?? ''}`)
    console.warn('[ifood:polling] ack falhou', merchantId, ack.status, ack.error)
  }

  const sorted = [...poll.events].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  )

  for (const ev of sorted) {
    const processed = await processIfoodOfficialEvent({
      integration: {
        id: integ.id,
        tenantId: integ.tenantId,
        autoAcceptOrders: integ.autoAcceptOrders,
      },
      event: {
        eventId: ev.id,
        orderId: ev.orderId,
        merchantId: ev.merchantId,
        eventCode: ev.fullCode,
      },
      rawPayload: ev,
      accessToken: token,
    })

    if (processed.ok) {
      result.processedEventIds.push(ev.id)
    } else if (processed.message) {
      result.errors.push(`event ${ev.id}: ${processed.message}`)
    }
  }

  // Eventos com parse incompleto ainda foram ACKados — Firefly Audit exige isso.
  for (const rawId of ackIds) {
    if (!result.processedEventIds.includes(rawId)) {
      result.processedEventIds.push(rawId)
    }
  }

  return result
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * Várias tentativas de GET :polling + ACK (webhook não deve dar ACK direto — Firefly Audit).
 */
export async function burstPollIfoodEventsForIntegration(
  integ: IfoodIntegrationPollTarget,
  opts?: { attempts?: number; delayMs?: number }
): Promise<IfoodIntegrationPollResult> {
  const attempts = Math.max(1, opts?.attempts ?? 40)
  const delayMs = Math.max(250, opts?.delayMs ?? 500)
  let last = await runIfoodEventsPollingForIntegration(integ)
  if (last.eventsReceived > 0) return last

  for (let i = 1; i < attempts; i++) {
    await sleepMs(delayMs)
    last = await runIfoodEventsPollingForIntegration(integ)
    if (last.eventsReceived > 0) return last
  }
  return last
}

/**
 * Dispara polling imediato para a loja do tenant (após confirmar/cancelar/despachar no painel).
 */
export async function runIfoodEventsPollingForTenant(tenantId: string): Promise<IfoodIntegrationPollResult | null> {
  const integ = await prisma.tenantIfoodIntegration.findUnique({
    where: { tenantId },
    select: {
      id: true,
      tenantId: true,
      merchantId: true,
      enabled: true,
      autoAcceptOrders: true,
      ifoodAccessToken: true,
    },
  })
  if (!integ?.enabled || !integ.merchantId?.trim() || !integ.ifoodAccessToken) return null

  return runIfoodEventsPollingForIntegration({
    id: integ.id,
    tenantId: integ.tenantId,
    merchantId: integ.merchantId.trim(),
    autoAcceptOrders: integ.autoAcceptOrders,
  })
}

/**
 * Um ciclo de polling para todas as integrações iFood ativas com OAuth.
 */
export async function runIfoodEventsPollingTick(): Promise<IfoodPollingTickStats> {
  const stats: IfoodPollingTickStats = {
    integrations: 0,
    polled: 0,
    eventsReceived: 0,
    eventsAcked: 0,
    errors: [],
  }

  try {
    const integrations = await prisma.tenantIfoodIntegration.findMany({
      where: {
        enabled: true,
        merchantId: { not: null },
        ifoodAccessToken: { not: null },
      },
      select: {
        id: true,
        tenantId: true,
        merchantId: true,
        autoAcceptOrders: true,
      },
    })

    stats.integrations = integrations.length

    for (const integ of integrations) {
      const merchantId = integ.merchantId?.trim()
      if (!merchantId) continue

      const row = await runIfoodEventsPollingForIntegration({
        id: integ.id,
        tenantId: integ.tenantId,
        merchantId,
        autoAcceptOrders: integ.autoAcceptOrders,
      })

      if (row.polled) stats.polled += 1
      stats.eventsReceived += row.eventsReceived
      stats.eventsAcked += row.eventsAcked
      stats.errors.push(...row.errors)
    }

    return stats
  } catch (e) {
    stats.errors.push(e instanceof Error ? e.message : 'tick failed')
    return stats
  }
}

/** Inicia polling embutido no processo Node (fallback se o worker PM2 cair). */
export function startEmbeddedIfoodEventsPolling(): void {
  // Com worker PM2 ativo, dois pollers na mesma loja competem na fila e o Firefly Audit perde 1 evento (9/10).
  // Só habilite com IFOOD_EMBEDDED_POLLING=1 se não houver ifood-events-polling no PM2.
  if (process.env.IFOOD_EMBEDDED_POLLING !== '1') return
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== 'nodejs') return

  const pollMs = Number(process.env.IFOOD_EVENTS_POLL_MS || '2000')
  if (!Number.isFinite(pollMs) || pollMs < 1000) return

  if ((globalThis as { __ifoodPollingStarted?: boolean }).__ifoodPollingStarted) return
  ;(globalThis as { __ifoodPollingStarted?: boolean }).__ifoodPollingStarted = true

  console.log('[ifood:polling] embedded iniciado intervalo=%dms', pollMs)
  setInterval(() => {
    void runIfoodEventsPollingTick().catch((e) =>
      console.error('[ifood:polling] embedded tick failed', e)
    )
  }, pollMs)
  void runIfoodEventsPollingTick().catch((e) =>
    console.error('[ifood:polling] embedded tick failed', e)
  )
}
