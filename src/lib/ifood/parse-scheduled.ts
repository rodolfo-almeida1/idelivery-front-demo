import { formatDateTime } from '@/lib/utils/format'

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>
  }
  return null
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim()
}

function parseDate(v: unknown): Date | null {
  const s = str(v)
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

export type IfoodScheduleInfo = {
  orderTiming: 'IMMEDIATE' | 'SCHEDULED' | null
  scheduledFor: Date | null
  deliveryWindowEnd: Date | null
  preparationStartDateTime: Date | null
  /** Texto pronto para UI e notas (ex.: "25/04/2024, 16:00 – 16:30") */
  scheduleLabel: string | null
}

const EMPTY: IfoodScheduleInfo = {
  orderTiming: null,
  scheduledFor: null,
  deliveryWindowEnd: null,
  preparationStartDateTime: null,
  scheduleLabel: null,
}

function buildScheduleLabel(start: Date, end: Date | null): string {
  const startLabel = formatDateTime(start)
  if (!end) return startLabel
  const endLabel = formatDateTime(end)
  if (startLabel === endLabel) return startLabel
  return `${startLabel} – ${endLabel}`
}

/**
 * Extrai agendamento do pedido iFood (GET /orders/{id}).
 * @see https://developer.ifood.com.br/en-US/docs/guides/modules/order/scheduled-orders
 */
export function parseIfoodScheduleFromOrderDetails(orderDetails: unknown): IfoodScheduleInfo {
  const r = asRecord(orderDetails)
  if (!r) return { ...EMPTY }

  const orderTimingRaw = str(r.orderTiming).toUpperCase()
  const orderTiming =
    orderTimingRaw === 'SCHEDULED' || orderTimingRaw === 'IMMEDIATE'
      ? orderTimingRaw
      : null

  const scheduleBlock = asRecord(r.schedule) ?? asRecord(r.scheduled)
  const deliveryStart = parseDate(
    scheduleBlock?.deliveryDateTimeStart ??
      scheduleBlock?.deliveryDateTime ??
      r.deliveryDateTimeStart
  )
  const deliveryEnd = parseDate(scheduleBlock?.deliveryDateTimeEnd ?? r.deliveryDateTimeEnd)
  const preparationStart = parseDate(
    r.preparationStartDateTime ?? scheduleBlock?.preparationStartDateTime
  )

  const isScheduled = orderTiming === 'SCHEDULED' || Boolean(deliveryStart)
  const scheduledFor = deliveryStart ?? (isScheduled ? preparationStart : null)

  if (!isScheduled && !scheduledFor) {
    return { ...EMPTY, orderTiming }
  }

  const scheduleLabel = scheduledFor ? buildScheduleLabel(scheduledFor, deliveryEnd) : null

  return {
    orderTiming: isScheduled ? 'SCHEDULED' : orderTiming,
    scheduledFor,
    deliveryWindowEnd: deliveryEnd,
    preparationStartDateTime: preparationStart,
    scheduleLabel,
  }
}

/** Observação livre do cliente no pedido iFood (`extraInfo`). */
export function parseIfoodExtraInfo(orderDetails: unknown): string | null {
  const r = asRecord(orderDetails)
  const extra = str(r?.extraInfo)
  return extra || null
}
