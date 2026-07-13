import { subDays, startOfDay, endOfDay } from 'date-fns'
import { utcToZonedTime, zonedTimeToUtc } from 'date-fns-tz'

/** Horário oficial do Brasil (Brasília), sem DST desde 2019. */
export const APP_TIME_ZONE = 'America/Sao_Paulo'

/**
 * Intervalo em UTC para consultas Prisma: do início do dia (D − days)
 * até o fim do “hoje” no calendário de Brasília.
 */
export function analyticsRangeUtcFromDays(days: number, endUtc: Date = new Date()) {
  const zonedNow = utcToZonedTime(endUtc, APP_TIME_ZONE)
  const zonedStart = startOfDay(subDays(zonedNow, days))
  const zonedEnd = endOfDay(zonedNow)
  return {
    start: zonedTimeToUtc(zonedStart, APP_TIME_ZONE),
    end: zonedTimeToUtc(zonedEnd, APP_TIME_ZONE),
  }
}

/**
 * Interpreta início/fim de calendário em Brasília e devolve instantes UTC.
 */
export function analyticsRangeUtcFromParams(start: Date, end: Date) {
  const zStart = utcToZonedTime(start, APP_TIME_ZONE)
  const zEnd = utcToZonedTime(end, APP_TIME_ZONE)
  return {
    start: zonedTimeToUtc(startOfDay(zStart), APP_TIME_ZONE),
    end: zonedTimeToUtc(endOfDay(zEnd), APP_TIME_ZONE),
  }
}

/** Hora 0–23 do pedido no relógio de Brasília (ex.: gráfico de pico). */
export function getBrazilHourOfOrder(createdAt: Date | string): number {
  const d = typeof createdAt === 'string' ? new Date(createdAt) : createdAt
  const h = new Intl.DateTimeFormat('pt-BR', {
    timeZone: APP_TIME_ZONE,
    hour: 'numeric',
    hour12: false,
  }).format(d)
  return parseInt(h, 10)
}

/**
 * Início do dia de calendário em Brasília (00:00) expresso como instante UTC.
 * `daysFromToday = 0` → hoje; `1` → ontem 00:00 em SP, etc.
 */
export function brazilCalendarStartUtc(daysFromToday: number, anchorUtc: Date = new Date()): Date {
  const spWall = utcToZonedTime(anchorUtc, APP_TIME_ZONE)
  const dayWall = startOfDay(subDays(spWall, daysFromToday))
  return zonedTimeToUtc(dayWall, APP_TIME_ZONE)
}

/** Data de calendário em Brasília no formato YYYY-MM-DD (ex.: para input type="date"). */
export function brazilTodayYmd(anchorUtc: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(anchorUtc)
}

/**
 * Intervalo UTC [start, end] para um único dia de calendário em Brasília (YYYY-MM-DD).
 * Brasil sem horário de verão: UTC−3.
 */
export function brazilDayRangeUtcFromYmd(ymd: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
  if (!match) {
    throw new Error('Data inválida. Use YYYY-MM-DD.')
  }
  const y = parseInt(match[1], 10)
  const mo = parseInt(match[2], 10)
  const d = parseInt(match[3], 10)
  const start = new Date(Date.UTC(y, mo - 1, d, 3, 0, 0, 0))
  const nextDayStart = new Date(Date.UTC(y, mo - 1, d + 1, 3, 0, 0, 0))
  const end = new Date(nextDayStart.getTime() - 1)
  return { start, end }
}
