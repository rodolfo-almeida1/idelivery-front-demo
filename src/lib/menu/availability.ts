export type MenuAvailabilityMode = 'INHERIT' | 'HIDE' | 'UNAVAILABLE'

export type MenuAvailabilityWindow = {
  days?: number[]
  start?: string
  end?: string
}

export type MenuAvailabilityCarrier = {
  availabilityEnabled?: boolean | null
  availabilitySchedule?: unknown
  availabilityMode?: string | null
}

export type AvailabilityStatus = {
  available: boolean
  mode: MenuAvailabilityMode
  inherited: boolean
}

const DEFAULT_TIME_ZONE = 'America/Sao_Paulo'

function normalizeDay(day: unknown): number | null {
  const n = Number(day)
  if (!Number.isInteger(n)) return null
  if (n < 0 || n > 6) return null
  return n
}

function normalizeTime(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function sanitizeAvailabilitySchedule(input: unknown): MenuAvailabilityWindow[] {
  if (!Array.isArray(input)) return []
  const out: MenuAvailabilityWindow[] = []
  for (const raw of input.slice(0, 21)) {
    if (!raw || typeof raw !== 'object') continue
    const row = raw as Record<string, unknown>
    const days = Array.isArray(row.days)
      ? [...new Set(row.days.map(normalizeDay).filter((d): d is number => d != null))]
      : []
    const start = normalizeTime(row.start)
    const end = normalizeTime(row.end)
    if (!days.length || !start || !end) continue
    out.push({ days, start, end })
  }
  return out
}

export function normalizeAvailabilityMode(input: unknown, fallback: MenuAvailabilityMode): MenuAvailabilityMode {
  if (input === 'HIDE' || input === 'UNAVAILABLE' || input === 'INHERIT') return input
  return fallback
}

function minutesFromTime(value: string): number {
  const [h, m] = value.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function saoPauloNowParts(date = new Date()): { day: number; minuteOfDay: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: DEFAULT_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Sun'
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || '0')
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || '0')
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  return { day: dayMap[weekday] ?? 0, minuteOfDay: hour * 60 + minute }
}

export function isScheduleAvailableNow(scheduleInput: unknown, date = new Date()): boolean {
  const schedule = sanitizeAvailabilitySchedule(scheduleInput)
  if (!schedule.length) return true
  const now = saoPauloNowParts(date)
  for (const window of schedule) {
    const start = minutesFromTime(window.start!)
    const end = minutesFromTime(window.end!)
    if (start === end) continue
    if (start < end) {
      if (window.days?.includes(now.day) && now.minuteOfDay >= start && now.minuteOfDay < end) return true
      continue
    }
    const previousDay = (now.day + 6) % 7
    if (window.days?.includes(now.day) && now.minuteOfDay >= start) return true
    if (window.days?.includes(previousDay) && now.minuteOfDay < end) return true
  }
  return false
}

export function getAvailabilityStatus(
  item: MenuAvailabilityCarrier,
  parent?: MenuAvailabilityCarrier | null,
  date = new Date()
): AvailabilityStatus {
  const itemMode = normalizeAvailabilityMode(item.availabilityMode, 'INHERIT')
  if (item.availabilityEnabled) {
    return {
      available: isScheduleAvailableNow(item.availabilitySchedule, date),
      mode: itemMode === 'INHERIT' ? 'HIDE' : itemMode,
      inherited: false,
    }
  }
  if (parent?.availabilityEnabled) {
    return {
      available: isScheduleAvailableNow(parent.availabilitySchedule, date),
      mode: normalizeAvailabilityMode(parent.availabilityMode, 'HIDE') === 'INHERIT'
        ? 'HIDE'
        : normalizeAvailabilityMode(parent.availabilityMode, 'HIDE'),
      inherited: true,
    }
  }
  return { available: true, mode: 'HIDE', inherited: false }
}

export function shouldHideUnavailable(status: AvailabilityStatus): boolean {
  return !status.available && status.mode === 'HIDE'
}
