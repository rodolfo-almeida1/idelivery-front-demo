/** Validação client-side de agendamento vs horário de funcionamento (Brasília / data local). */

export type OperatingHoursDay = {
  dayOfWeek: string
  isOpen: boolean
  deliveryEnabled?: boolean | null
  pickupEnabled?: boolean | null
  openTime?: string | null
  closeTime?: string | null
}

const DAY_KEYS = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const

function timeToMinutes(time: string): number | null {
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return h * 60 + m
}

function parseSlots(openTime?: string | null, closeTime?: string | null) {
  const opens = (openTime || '').split('|').map((v) => v.trim()).filter(Boolean)
  const closes = (closeTime || '').split('|').map((v) => v.trim()).filter(Boolean)
  const count = Math.min(opens.length, closes.length)
  const slots: Array<{ open: number; close: number }> = []
  for (let i = 0; i < count; i++) {
    const open = timeToMinutes(opens[i])
    const close = timeToMinutes(closes[i])
    if (open == null || close == null) continue
    slots.push({ open, close })
  }
  return slots
}

function ymdToDayOfWeek(ymd: string): string | null {
  const [y, mo, d] = ymd.split('-').map(Number)
  if (!y || !mo || !d) return null
  const local = new Date(y, mo - 1, d)
  if (Number.isNaN(local.getTime())) return null
  return DAY_KEYS[local.getDay()] ?? null
}

function minutesInSlot(minutes: number, slot: { open: number; close: number }): boolean {
  if (slot.close > slot.open) return minutes >= slot.open && minutes < slot.close
  return minutes >= slot.open || minutes < slot.close
}

/** True se data/hora caem em um slot aberto do dia (e serviço delivery/retirada habilitado). */
export function isScheduleWithinOperatingHours(input: {
  scheduledDate: string
  scheduledTime: string
  orderType: 'DELIVERY' | 'PICKUP'
  operatingHours: OperatingHoursDay[]
}): boolean {
  if (!input.scheduledDate || !input.scheduledTime) return false
  if (!input.operatingHours?.length) return true

  const dayOfWeek = ymdToDayOfWeek(input.scheduledDate)
  if (!dayOfWeek) return false
  const minutes = timeToMinutes(input.scheduledTime)
  if (minutes == null) return false

  const hours = input.operatingHours.find((h) => h.dayOfWeek === dayOfWeek)
  if (!hours?.isOpen) return false
  if (input.orderType === 'DELIVERY' && hours.deliveryEnabled === false) return false
  if (input.orderType === 'PICKUP' && hours.pickupEnabled === false) return false

  const slots = parseSlots(hours.openTime, hours.closeTime)
  if (slots.length === 0) return true
  return slots.some((slot) => minutesInSlot(minutes, slot))
}
