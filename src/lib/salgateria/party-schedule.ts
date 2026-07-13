import { APP_TIME_ZONE, brazilTodayYmd } from '@/lib/utils/brazil-time'

export const PARTY_LEAD_MINUTE_OPTIONS = [30, 60, 90, 120, 180, 360, 720, 1440] as const

export function normalizePartyMinLeadMinutes(raw: unknown): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return 30
  return Math.min(10_080, Math.max(0, Math.round(n)))
}

export function formatPartyLeadMinutes(minutes: number): string {
  const m = normalizePartyMinLeadMinutes(minutes)
  if (m === 0) return 'agora'
  if (m < 60) return `${m} minuto${m === 1 ? '' : 's'}`
  if (m % 60 === 0) {
    const h = m / 60
    return h === 1 ? '1 hora' : `${h} horas`
  }
  const h = Math.floor(m / 60)
  const rest = m % 60
  return `${h}h ${rest}min`
}

/** Horário mínimo (HH:mm) em Brasília para agendar a partir de agora + antecedência. */
export function brazilMinScheduleTimeHm(leadMinutes: number, anchorUtc = new Date()): string {
  const minMs = anchorUtc.getTime() + normalizePartyMinLeadMinutes(leadMinutes) * 60_000
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(minMs))
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
}

export function isPartyScheduleValid(input: {
  scheduledDate: string
  scheduledTime: string
  minLeadMinutes: number
  now?: Date
}): boolean {
  if (!input.scheduledDate || !input.scheduledTime) return false
  const scheduled = new Date(`${input.scheduledDate}T${input.scheduledTime}:00`)
  if (Number.isNaN(scheduled.getTime())) return false
  const minMs = (input.now ?? new Date()).getTime() + normalizePartyMinLeadMinutes(input.minLeadMinutes) * 60_000
  return scheduled.getTime() >= minMs
}

export function partyScheduleMinDateYmd(now = new Date()): string {
  return brazilTodayYmd(now)
}

export function partyScheduleMinTimeForDate(
  scheduledDate: string,
  minLeadMinutes: number,
  now = new Date()
): string | undefined {
  if (!scheduledDate || scheduledDate !== brazilTodayYmd(now)) return undefined
  return brazilMinScheduleTimeHm(minLeadMinutes, now)
}
