/** Prazos operacionais do lojista para alertas de fila (amarelo = metade; vermelho = prazo cheio). */

export type OrderSlaConfig = {
  deliveryMinutes: number
  pickupMinutes: number
}

export const DEFAULT_DELIVERY_SLA_MINUTES = 45
export const DEFAULT_PICKUP_SLA_MINUTES = 30

export type OrderUrgencyLevel = 'ok' | 'warning' | 'critical'

export function normalizeSlaMinutes(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(180, Math.round(n))
}

export function buildOrderSlaConfig(input: {
  defaultEstimatedDeliveryMinutes?: number | null
  defaultEstimatedPickupMinutes?: number | null
}): OrderSlaConfig {
  const deliveryMinutes = normalizeSlaMinutes(
    input.defaultEstimatedDeliveryMinutes,
    DEFAULT_DELIVERY_SLA_MINUTES
  )
  const pickupRaw = input.defaultEstimatedPickupMinutes
  const pickupMinutes = normalizeSlaMinutes(
    pickupRaw != null && pickupRaw > 0 ? pickupRaw : deliveryMinutes,
    deliveryMinutes
  )
  return { deliveryMinutes, pickupMinutes }
}

export function resolveOrderSlaMinutes(
  orderType: string | null | undefined,
  config: OrderSlaConfig
): number {
  const t = String(orderType || '').toUpperCase()
  if (t === 'PICKUP') return config.pickupMinutes
  return config.deliveryMinutes
}

export function elapsedMinutesSince(createdAt: string | Date, nowMs = Date.now()): number {
  const t = typeof createdAt === 'string' ? new Date(createdAt).getTime() : createdAt.getTime()
  if (!Number.isFinite(t)) return 0
  return Math.max(0, Math.floor((nowMs - t) / 60000))
}

/**
 * Amarelo quando passou metade do tempo configurado; vermelho só após o tempo completo.
 */
export function orderUrgencyLevel(
  createdAt: string | Date,
  slaMinutes: number,
  nowMs = Date.now()
): OrderUrgencyLevel {
  const sla = normalizeSlaMinutes(slaMinutes, DEFAULT_DELIVERY_SLA_MINUTES)
  const mins = elapsedMinutesSince(createdAt, nowMs)
  if (mins >= sla) return 'critical'
  if (mins >= sla / 2) return 'warning'
  return 'ok'
}

/**
 * Encomendas/agendados: atraso só depois do horário marcado (não pelo tempo desde a criação).
 * Atenção nos últimos `warningMinutes` antes do horário (padrão: metade do SLA da loja).
 */
export function orderUrgencyLevelForScheduled(
  scheduledFor: string | Date,
  options?: { warningMinutesBefore?: number; nowMs?: number }
): OrderUrgencyLevel {
  const nowMs = options?.nowMs ?? Date.now()
  const scheduledMs =
    typeof scheduledFor === 'string' ? new Date(scheduledFor).getTime() : scheduledFor.getTime()
  if (!Number.isFinite(scheduledMs)) return 'ok'

  if (nowMs >= scheduledMs) return 'critical'

  const warningMinutes = Math.max(
    1,
    Math.round(Number(options?.warningMinutesBefore ?? DEFAULT_DELIVERY_SLA_MINUTES / 2) || 1)
  )
  const msUntil = scheduledMs - nowMs
  if (msUntil <= warningMinutes * 60_000) return 'warning'
  return 'ok'
}

export function orderUrgencyBadgeLabel(level: OrderUrgencyLevel): string | null {
  if (level === 'warning') return 'Atenção'
  if (level === 'critical') return 'Atraso'
  return null
}
