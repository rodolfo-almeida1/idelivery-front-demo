import { prisma } from '@/lib/prisma/client'

export type OutboundQueueHealthSnapshot = {
  pending: number
  stalePending: number
  stalePendingThresholdMinutes: number
  processing: number
  stuckProcessing: number
  stuckProcessingThresholdMinutes: number
  failed24h: number
  oldestPendingAgeMinutes: number | null
  alerts: Array<{ level: 'warning' | 'error'; code: string; message: string }>
}

function numEnv(name: string, fallback: number): number {
  const v = Number(process.env[name])
  return Number.isFinite(v) && v > 0 ? v : fallback
}

/**
 * Métricas da fila outbound + regras de alerta (Sentry via caller).
 * Chamado pela rota /api/cron/outbound-queue-health (cron na VPS).
 */
export async function getOutboundQueueHealthSnapshot(): Promise<OutboundQueueHealthSnapshot> {
  const staleM = numEnv('OUTBOUND_ALERT_STALE_PENDING_MINUTES', 25)
  const stuckM = numEnv('OUTBOUND_ALERT_STUCK_PROCESSING_MINUTES', 12)
  const minFailed = numEnv('OUTBOUND_ALERT_FAILED_24H_MIN', 3)

  const now = new Date()
  const staleBefore = new Date(now.getTime() - staleM * 60_000)
  const stuckBefore = new Date(now.getTime() - stuckM * 60_000)
  const failedSince = new Date(now.getTime() - 24 * 60 * 60_000)

  const [pending, stalePending, processing, stuckProcessing, failed24h, oldestPending] =
    await Promise.all([
      prisma.outboundIntegrationJob.count({ where: { status: 'PENDING' } }),
      prisma.outboundIntegrationJob.count({
        where: { status: 'PENDING', createdAt: { lt: staleBefore } },
      }),
      prisma.outboundIntegrationJob.count({ where: { status: 'PROCESSING' } }),
      prisma.outboundIntegrationJob.count({
        where: { status: 'PROCESSING', updatedAt: { lt: stuckBefore } },
      }),
      prisma.outboundIntegrationJob.count({
        where: { status: 'FAILED', updatedAt: { gte: failedSince } },
      }),
      prisma.outboundIntegrationJob.findFirst({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
    ])

  const oldestPendingAgeMinutes = oldestPending
    ? Math.max(0, Math.floor((now.getTime() - oldestPending.createdAt.getTime()) / 60_000))
    : null

  const alerts: OutboundQueueHealthSnapshot['alerts'] = []

  if (stuckProcessing > 0) {
    alerts.push({
      level: 'error',
      code: 'outbound_stuck_processing',
      message: `Fila WhatsApp (outbox): ${stuckProcessing} job(s) em PROCESSING há mais de ${stuckM} min (worker pode ter travado ou reiniciado no meio do envio).`,
    })
  }
  if (stalePending > 0) {
    alerts.push({
      level: 'warning',
      code: 'outbound_stale_pending',
      message: `Fila WhatsApp (outbox): ${stalePending} job(s) PENDING há mais de ${staleM} min (worker lento, parado ou fila acumulada).`,
    })
  }
  if (failed24h >= minFailed) {
    alerts.push({
      level: 'warning',
      code: 'outbound_failed_spike',
      message: `Fila WhatsApp (outbox): ${failed24h} job(s) FAILED nas últimas 24h (limiar ${minFailed}). Ver last_error na tabela outbound_integration_jobs.`,
    })
  }

  return {
    pending,
    stalePending,
    stalePendingThresholdMinutes: staleM,
    processing,
    stuckProcessing,
    stuckProcessingThresholdMinutes: stuckM,
    failed24h,
    oldestPendingAgeMinutes,
    alerts,
  }
}
