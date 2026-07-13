/**
 * Utilitários para validação de horários de funcionamento
 */

import { prisma } from '@/lib/prisma/client'
import { DayOfWeek, OrderType } from '@prisma/client'

export interface OperatingHoursStatus {
  isOpen: boolean
  isDeliveryOpen?: boolean
  isPickupOpen?: boolean
  currentDay: DayOfWeek
  openTime?: string
  closeTime?: string
  nextOpenTime?: string
  message?: string
  serviceModeMessage?: string
}

/**
 * Obtém o dia da semana atual (no horário de Brasília)
 */
export function getCurrentDayOfWeek(): DayOfWeek {
  // Converte para horário de Brasília
  const now = new Date()
  const brasiliaTime = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  const day = brasiliaTime.getDay()
  const days: DayOfWeek[] = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ]
  return days[day]
}

/**
 * Converte string de hora (HH:mm) para minutos do dia
 */
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/**
 * Converte minutos do dia para string de hora (HH:mm)
 */
function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

type DailySlot = {
  openTime: string
  closeTime: string
  openMinutes: number
  closeMinutes: number
}

function parseDailySlots(openTime?: string | null, closeTime?: string | null): DailySlot[] {
  const splitValue = (value?: string | null) =>
    (value || '')
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean)

  const opens = splitValue(openTime)
  const closes = splitValue(closeTime)
  const count = Math.min(opens.length, closes.length)

  const slots: DailySlot[] = []
  for (let i = 0; i < count; i++) {
    const o = opens[i]
    const c = closes[i]
    if (!o || !c) continue
    slots.push({
      openTime: o,
      closeTime: c,
      openMinutes: timeToMinutes(o),
      closeMinutes: timeToMinutes(c),
    })
  }
  return slots.sort((a, b) => a.openMinutes - b.openMinutes)
}

function isCurrentTimeWithinSlot(currentTime: number, slot: DailySlot): boolean {
  if (slot.closeMinutes > slot.openMinutes) {
    return currentTime >= slot.openMinutes && currentTime < slot.closeMinutes
  }
  // Faixa atravessa meia-noite (ex: 22:00-02:00)
  return currentTime >= slot.openMinutes || currentTime < slot.closeMinutes
}

/**
 * Verifica se o estabelecimento está aberto no momento
 */
export async function checkOperatingHours(tenantId: string): Promise<OperatingHoursStatus> {
  const currentDay = getCurrentDayOfWeek()
  
  // Converte para horário de Brasília (UTC-3)
  const now = new Date()
  const brasiliaTime = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))
  const currentHour = brasiliaTime.getHours()
  const currentMinute = brasiliaTime.getMinutes()
  const currentTime = timeToMinutes(`${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`)

  console.log('🕐 [checkOperatingHours] Verificando horário:', {
    tenantId,
    currentDay,
    utcTime: `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`,
    brasiliaTime: `${currentHour}:${String(currentMinute).padStart(2, '0')}`,
    currentTimeMinutes: currentTime
  })

  const hours = await prisma.operatingHours.findUnique({
    where: {
      tenantId_dayOfWeek: {
        tenantId,
        dayOfWeek: currentDay,
      },
    },
  })

  console.log('🕐 [checkOperatingHours] Horários encontrados:', {
    found: !!hours,
    isOpen: hours?.isOpen,
    openTime: hours?.openTime,
    closeTime: hours?.closeTime,
    parsedSlots: parseDailySlots(hours?.openTime, hours?.closeTime),
  })

  if (!hours || !hours.isOpen) {
    // Busca próximo dia aberto
    const allHours = await prisma.operatingHours.findMany({
      where: { tenantId, isOpen: true },
      orderBy: { dayOfWeek: 'asc' },
    })

    if (allHours.length === 0) {
      return {
        isOpen: false,
        isDeliveryOpen: false,
        isPickupOpen: false,
        currentDay,
        message: 'Estabelecimento fechado',
      }
    }

    // Encontra próximo dia aberto
    const dayOrder: DayOfWeek[] = [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ]
    const currentIndex = dayOrder.indexOf(currentDay)
    
    const dayLabels: Record<DayOfWeek, string> = {
      MONDAY: 'segunda', TUESDAY: 'terça', WEDNESDAY: 'quarta', THURSDAY: 'quinta',
      FRIDAY: 'sexta', SATURDAY: 'sábado', SUNDAY: 'domingo',
    }
    let nextOpenDay: OperatingHoursStatus['nextOpenTime']
    for (let i = 1; i <= 7; i++) {
      const nextIndex = (currentIndex + i) % 7
      const nextDay = dayOrder[nextIndex]
      const nextDayHours = allHours.find((h) => h.dayOfWeek === nextDay)
      const nextDaySlots = parseDailySlots(nextDayHours?.openTime, nextDayHours?.closeTime)
      if (nextDaySlots.length > 0) {
        const label = i === 1 ? 'Amanhã' : dayLabels[nextDay]
        nextOpenDay = `${label} às ${nextDaySlots[0].openTime}`
        break
      }
    }

    return {
      isOpen: false,
      isDeliveryOpen: false,
      isPickupOpen: false,
      currentDay,
      nextOpenTime: nextOpenDay,
      message: nextOpenDay ? `Reabre ${nextOpenDay}` : 'Sem previsão de abertura',
    }
  }

  const slots = parseDailySlots(hours.openTime, hours.closeTime)
  if (slots.length === 0) {
    const deliveryEnabled = Boolean(hours.deliveryEnabled)
    const pickupEnabled = Boolean(hours.pickupEnabled)
    const modeMessage =
      deliveryEnabled && pickupEnabled
        ? 'Estabelecimento aberto'
        : deliveryEnabled
          ? 'Aberto no momento somente para delivery'
          : pickupEnabled
            ? 'Aberto no momento somente para retirada'
            : 'Estabelecimento fechado'
    return {
      isOpen: deliveryEnabled || pickupEnabled,
      isDeliveryOpen: deliveryEnabled,
      isPickupOpen: pickupEnabled,
      currentDay,
      openTime: hours.openTime || undefined,
      closeTime: hours.closeTime || undefined,
      message: modeMessage,
    }
  }

  const activeSlot = slots.find((slot) => isCurrentTimeWithinSlot(currentTime, slot))
  const isOpen = !!activeSlot

  if (isOpen) {
    const deliveryEnabled = Boolean(hours.deliveryEnabled)
    const pickupEnabled = Boolean(hours.pickupEnabled)
    const serviceModeMessage =
      deliveryEnabled && pickupEnabled
        ? undefined
        : deliveryEnabled
          ? 'No momento, pedidos apenas para delivery.'
          : pickupEnabled
            ? 'No momento, pedidos apenas para retirada.'
            : 'No momento, loja sem modalidade de atendimento ativa.'
    const result = {
      isOpen: deliveryEnabled || pickupEnabled,
      isDeliveryOpen: deliveryEnabled,
      isPickupOpen: pickupEnabled,
      currentDay,
      openTime: activeSlot?.openTime,
      closeTime: activeSlot?.closeTime,
      message:
        deliveryEnabled || pickupEnabled
          ? `Aberto até ${activeSlot?.closeTime}`
          : 'Loja fechada',
      serviceModeMessage,
    }
    console.log('✅ [checkOperatingHours] Estabelecimento ABERTO:', result)
    return result
  } else {
    // Está fechado no dia atual - calcular próxima abertura
    let nextOpenTime: string | undefined
    const nextTodaySlot = slots.find((slot) => slot.openMinutes > currentTime)
    if (nextTodaySlot) {
      nextOpenTime = `Hoje às ${nextTodaySlot.openTime}`
    } else {
      // Após horário de fechamento - buscar próximo dia
      const allHours = await prisma.operatingHours.findMany({
        where: { tenantId, isOpen: true },
        orderBy: { dayOfWeek: 'asc' },
      })
      const dayOrder: DayOfWeek[] = [
        'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY',
      ]
      const dayLabels: Record<DayOfWeek, string> = {
        MONDAY: 'segunda', TUESDAY: 'terça', WEDNESDAY: 'quarta', THURSDAY: 'quinta',
        FRIDAY: 'sexta', SATURDAY: 'sábado', SUNDAY: 'domingo',
      }
      const currentIndex = dayOrder.indexOf(currentDay)
      for (let i = 1; i <= 7; i++) {
        const nextIndex = (currentIndex + i) % 7
        const nextDay = dayOrder[nextIndex]
        const nextDayHours = allHours.find((h) => h.dayOfWeek === nextDay)
        const nextDaySlots = parseDailySlots(nextDayHours?.openTime, nextDayHours?.closeTime)
        if (nextDaySlots.length > 0) {
          const label = i === 1 ? 'Amanhã' : dayLabels[nextDay]
          nextOpenTime = `${label} às ${nextDaySlots[0].openTime}`
          break
        }
      }
    }
    const result = {
      isOpen: false,
      isDeliveryOpen: false,
      isPickupOpen: false,
      currentDay,
      openTime: slots[0]?.openTime,
      closeTime: slots[0]?.closeTime,
      nextOpenTime,
      message: nextOpenTime ? `Reabre ${nextOpenTime}` : `Horário: ${slots.map((s) => `${s.openTime} às ${s.closeTime}`).join(' • ')}`,
    }
    console.log('❌ [checkOperatingHours] Estabelecimento FECHADO:', result)
    return result
  }
}

/**
 * Valida se o estabelecimento está aberto antes de criar pedido
 */
export async function validateOperatingHours(tenantId: string): Promise<{
  valid: boolean
  message?: string
  status?: OperatingHoursStatus
}> {
  const status = await checkOperatingHours(tenantId)
  
  if (!status.isOpen) {
    return {
      valid: false,
      message: status.message || 'Estabelecimento fechado no momento',
      status,
    }
  }

  return {
    valid: true,
    status,
  }
}

export async function validateOperatingHoursByOrderType(
  tenantId: string,
  orderType: OrderType
): Promise<{
  valid: boolean
  message?: string
  status?: OperatingHoursStatus
}> {
  const status = await checkOperatingHours(tenantId)
  if (!status.isOpen) {
    return {
      valid: false,
      message: status.message || 'Estabelecimento fechado no momento',
      status,
    }
  }

  if (orderType === OrderType.DELIVERY && status.isDeliveryOpen === false) {
    return {
      valid: false,
      message: 'No momento a loja está atendendo apenas retirada.',
      status,
    }
  }
  if ((orderType === OrderType.PICKUP || orderType === OrderType.DINE_IN) && status.isPickupOpen === false) {
    return {
      valid: false,
      message: 'No momento a loja está atendendo apenas delivery.',
      status,
    }
  }

  return { valid: true, status }
}



