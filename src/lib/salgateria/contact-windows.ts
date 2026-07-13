import { normalizeDigits } from '@/lib/utils/brazil-phone'
import { APP_TIME_ZONE } from '@/lib/utils/brazil-time'

export type SalgateriaContactAction = 'WHATSAPP' | 'CALL' | 'BOTH'

export type SalgateriaContactWindow = {
  dayOfWeek: string
  startTime: string
  endTime: string
}

export const SALGATERIA_CONTACT_DAY_OPTIONS = [
  { value: 'SUNDAY', label: 'Domingo' },
  { value: 'MONDAY', label: 'Segunda' },
  { value: 'TUESDAY', label: 'Terça' },
  { value: 'WEDNESDAY', label: 'Quarta' },
  { value: 'THURSDAY', label: 'Quinta' },
  { value: 'FRIDAY', label: 'Sexta' },
  { value: 'SATURDAY', label: 'Sábado' },
] as const

export const DEFAULT_SALGATERIA_CONTACT_WINDOWS: SalgateriaContactWindow[] = [
  { dayOfWeek: 'SATURDAY', startTime: '12:00', endTime: '23:59' },
  { dayOfWeek: 'SUNDAY', startTime: '00:00', endTime: '23:59' },
]

function timeToMinutes(time: string): number | null {
  const [h, m] = String(time || '')
    .split(':')
    .map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return h * 60 + m
}

function brazilNowParts(now = new Date()): { dayOfWeek: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const weekday = parts.find((p) => p.type === 'weekday')?.value
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0)
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0)
  const map: Record<string, string> = {
    Sun: 'SUNDAY',
    Mon: 'MONDAY',
    Tue: 'TUESDAY',
    Wed: 'WEDNESDAY',
    Thu: 'THURSDAY',
    Fri: 'FRIDAY',
    Sat: 'SATURDAY',
  }
  return { dayOfWeek: map[weekday || ''] ?? 'MONDAY', minutes: hour * 60 + minute }
}

function inWindow(minutes: number, start: number, end: number): boolean {
  if (end > start) return minutes >= start && minutes <= end
  return minutes >= start || minutes <= end
}

const SALGATERIA_DAY_SET = new Set<string>(SALGATERIA_CONTACT_DAY_OPTIONS.map((d) => d.value))

export function parseSalgateriaContactWindows(raw: unknown): SalgateriaContactWindow[] {
  if (!Array.isArray(raw)) return []
  const out: SalgateriaContactWindow[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const dayOfWeek = String((item as SalgateriaContactWindow).dayOfWeek || '').toUpperCase()
    const startTime = String((item as SalgateriaContactWindow).startTime || '').trim()
    const endTime = String((item as SalgateriaContactWindow).endTime || '').trim()
    if (!SALGATERIA_DAY_SET.has(dayOfWeek)) continue
    if (timeToMinutes(startTime) == null || timeToMinutes(endTime) == null) continue
    out.push({ dayOfWeek, startTime, endTime })
  }
  return out
}

/** Card de contato aparece só quando o horário atual (Brasília) cai em alguma janela. */
export function isSalgateriaContactWindowActive(
  windows: SalgateriaContactWindow[] | unknown,
  now = new Date()
): boolean {
  const list = Array.isArray(windows) ? parseSalgateriaContactWindows(windows) : []
  if (!list.length) return false
  const { dayOfWeek, minutes } = brazilNowParts(now)
  return list.some((w) => {
    if (w.dayOfWeek !== dayOfWeek) return false
    const start = timeToMinutes(w.startTime)
    const end = timeToMinutes(w.endTime)
    if (start == null || end == null) return false
    return inWindow(minutes, start, end)
  })
}

export function normalizeSalgateriaContactAction(raw: unknown): SalgateriaContactAction {
  const v = String(raw || '').toUpperCase()
  if (v === 'CALL' || v === 'BOTH') return v
  return 'WHATSAPP'
}

/** Digits for wa.me / tel (with Brazil country code when needed). */
export function salgateriaContactWaDigits(phone: string): string {
  let d = normalizeDigits(phone)
  if (d.length >= 10 && d.length <= 11) d = `55${d}`
  return d
}

export function salgateriaWhatsAppHref(phone: string): string {
  return `https://wa.me/${salgateriaContactWaDigits(phone)}`
}

export function salgateriaTelHref(phone: string): string {
  const d = salgateriaContactWaDigits(phone)
  return `tel:+${d}`
}
