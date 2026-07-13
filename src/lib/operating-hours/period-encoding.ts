/** Intervalos do dia em `openTime` / `closeTime` separados por `|` (ex.: 08:00|18:00). */

export type OperatingTimeSlot = {
  openTime: string
  closeTime: string
  openMinutes: number
  closeMinutes: number
}

export type TimeInterval = {
  openTime: string
  closeTime: string
}

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return hours * 60 + minutes
}

function splitValue(value?: string | null) {
  return (value || '')
    .split('|')
    .map((v) => v.trim())
    .filter(Boolean)
}

/** Todos os intervalos do dia (N períodos). */
export function splitIntervals(openTime?: string | null, closeTime?: string | null): TimeInterval[] {
  const opens = splitValue(openTime)
  const closes = splitValue(closeTime)
  const count = Math.min(opens.length, closes.length)
  const intervals: TimeInterval[] = []
  for (let i = 0; i < count; i++) {
    if (opens[i] && closes[i]) {
      intervals.push({ openTime: opens[i], closeTime: closes[i] })
    }
  }
  return intervals
}

export function mergeIntervals(intervals: TimeInterval[]): {
  openTime: string | null
  closeTime: string | null
} {
  const valid = intervals.filter((i) => i.openTime?.trim() && i.closeTime?.trim())
  if (valid.length === 0) {
    return { openTime: null, closeTime: null }
  }

  for (const interval of intervals) {
    const hasOpen = Boolean(interval.openTime?.trim())
    const hasClose = Boolean(interval.closeTime?.trim())
    if (hasOpen !== hasClose) {
      throw new Error('Preencha abertura e fechamento em cada intervalo.')
    }
  }

  return {
    openTime: valid.map((i) => i.openTime.trim()).join('|'),
    closeTime: valid.map((i) => i.closeTime.trim()).join('|'),
  }
}

export function parseDailySlots(openTime?: string | null, closeTime?: string | null): OperatingTimeSlot[] {
  return splitIntervals(openTime, closeTime)
    .map((interval) => ({
      openTime: interval.openTime,
      closeTime: interval.closeTime,
      openMinutes: timeToMinutes(interval.openTime),
      closeMinutes: timeToMinutes(interval.closeTime),
    }))
    .sort((a, b) => a.openMinutes - b.openMinutes)
}

export function isMinutesWithinSlot(nowMinutes: number, slot: OperatingTimeSlot): boolean {
  if (slot.closeMinutes > slot.openMinutes) {
    return nowMinutes >= slot.openMinutes && nowMinutes < slot.closeMinutes
  }
  return nowMinutes >= slot.openMinutes || nowMinutes < slot.closeMinutes
}

export function isNowWithinOperatingPeriods(
  openTime?: string | null,
  closeTime?: string | null,
  nowMinutes?: number
): boolean {
  const slots = parseDailySlots(openTime, closeTime)
  if (slots.length === 0) return false
  const current =
    nowMinutes ??
    (() => {
      const brasilia = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
      return brasilia.getHours() * 60 + brasilia.getMinutes()
    })()
  return slots.some((slot) => isMinutesWithinSlot(current, slot))
}

/** Compatibilidade: primeiros dois intervalos como campos legados. */
export function splitPeriods(openTime?: string | null, closeTime?: string | null) {
  const intervals = splitIntervals(openTime, closeTime)
  return {
    openTime: intervals[0]?.openTime ?? null,
    closeTime: intervals[0]?.closeTime ?? null,
    openTime2: intervals[1]?.openTime ?? null,
    closeTime2: intervals[1]?.closeTime ?? null,
  }
}

export function mergePeriods(
  openTime: string | null,
  closeTime: string | null,
  openTime2?: string | null,
  closeTime2?: string | null
) {
  const intervals: TimeInterval[] = []
  if (openTime?.trim() && closeTime?.trim()) {
    intervals.push({ openTime: openTime.trim(), closeTime: closeTime.trim() })
  }
  const o2 = openTime2?.trim() || null
  const c2 = closeTime2?.trim() || null
  if (o2 && c2) {
    intervals.push({ openTime: o2, closeTime: c2 })
  }
  if ((o2 && !c2) || (!o2 && c2)) {
    throw new Error('Para o 2º período, preencha abertura e fechamento.')
  }
  return mergeIntervals(intervals)
}
