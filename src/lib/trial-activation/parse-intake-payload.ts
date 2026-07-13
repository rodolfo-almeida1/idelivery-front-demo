import { mergePeriods, splitPeriods } from '@/lib/operating-hours/period-encoding'
import type { MenuInput, OperatingHourInput, NeighborhoodRow, DeliveryMode } from './provision-trial-tenant'

const VALID_DAYS_OF_WEEK = [
  'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY',
] as const

export function cleanStr(v: unknown, max = 255): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export function parseOperatingHours(raw: unknown): OperatingHourInput[] {
  if (!Array.isArray(raw)) {
    return VALID_DAYS_OF_WEEK.map((d) => ({ dayOfWeek: d, isOpen: true, openTime: '08:00', closeTime: '22:00' }))
  }
  return raw
    .filter((item: any) => VALID_DAYS_OF_WEEK.includes(item?.dayOfWeek))
    .map((item: any) => {
      const isOpen = Boolean(item.isOpen)
      if (!isOpen) {
        return {
          dayOfWeek: item.dayOfWeek as OperatingHourInput['dayOfWeek'],
          isOpen: false,
          openTime: '08:00',
          closeTime: '22:00',
        }
      }

      const split = splitPeriods(item.openTime, item.closeTime)
      const openTime = cleanStr(split.openTime ?? item.openTime, 5) || '08:00'
      const closeTime = cleanStr(split.closeTime ?? item.closeTime, 5) || '22:00'
      const openTime2 =
        cleanStr(item.openTime2, 5) || cleanStr(split.openTime2, 5) || undefined
      const closeTime2 =
        cleanStr(item.closeTime2, 5) || cleanStr(split.closeTime2, 5) || undefined
      const twoShifts = Boolean(item.twoShifts) || Boolean(openTime2 && closeTime2)

      if (twoShifts && openTime2 && closeTime2) {
        const merged = mergePeriods(openTime, closeTime, openTime2, closeTime2)
        return {
          dayOfWeek: item.dayOfWeek as OperatingHourInput['dayOfWeek'],
          isOpen: true,
          openTime: merged.openTime || openTime,
          closeTime: merged.closeTime || closeTime,
          twoShifts: true,
        }
      }

      return {
        dayOfWeek: item.dayOfWeek as OperatingHourInput['dayOfWeek'],
        isOpen: true,
        openTime,
        closeTime,
      }
    })
}

export function parseNeighborhoodRows(raw: unknown): NeighborhoodRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((r: any) => r?.neighborhood && typeof r.neighborhood === 'string')
    .map((r: any) => ({
      neighborhood: cleanStr(r.neighborhood, 120),
      fee: Math.max(0, Number(r.fee) || 0),
      estimatedTime: r.estimatedTime != null ? Math.max(0, Number(r.estimatedTime) || 0) : null,
    }))
    .filter((r) => r.neighborhood.length > 0)
}

export function parseMenuInput(body: Record<string, unknown>): MenuInput {
  const source = cleanStr(body.menuSource, 20)

  if (source === 'SKIP') return { source: 'SKIP' }

  if (source === 'ASSISTED') {
    return {
      source: 'ASSISTED',
      brief: cleanStr(body.menuBrief, 6000),
      fileUrl: cleanStr(body.menuFileUrl, 1024) || undefined,
      fileMimeType: cleanStr(body.menuFileMimeType, 100) || undefined,
      fileBase64: cleanStr(body.menuFileBase64, 500000) || undefined,
    }
  }

  if (source === 'FILE') {
    return {
      source: 'FILE',
      fileUrl: cleanStr(body.menuFileUrl, 1024),
      fileName: cleanStr(body.menuFileName, 255) || undefined,
      fileMimeType: cleanStr(body.menuFileMimeType, 100),
      fileBase64: cleanStr(body.menuFileBase64, 500000) || undefined,
    }
  }

  const url = cleanStr(body.menuUrl, 1024)
  const detectedSource =
    source === 'ANOTA_URL' || source === 'IFOOD_URL' ? source : 'OTHER_URL'
  return { source: detectedSource, url }
}

export function parseDeliveryMode(raw: unknown): DeliveryMode {
  const mode = cleanStr(raw, 30) as DeliveryMode
  const valid: DeliveryMode[] = ['WHOLE_CITY_FIXED', 'BY_NEIGHBORHOOD', 'PICKUP_ONLY']
  if (!valid.includes(mode)) throw new Error('Modo de entrega inválido.')
  return mode
}

export type OperationalIntakePayload = {
  businessType: string
  address?: string
  city?: string
  state?: string
  operatingHours: OperatingHourInput[]
  defaultPreparationTime: number
  defaultEstimatedDeliveryMinutes: number
  deliveryMode: DeliveryMode
  deliveryCityFee?: number
  deliveryCity?: string
  deliveryState?: string
  neighborhoodRows?: NeighborhoodRow[]
  menu: MenuInput
  logoStaging?: { sessionId: string; filename: string }
  logoUrl?: string
}

export function parseOperationalIntake(body: Record<string, unknown>): OperationalIntakePayload {
  const deliveryMode = parseDeliveryMode(body.deliveryMode)
  return {
    businessType: cleanStr(body.businessType, 60) || 'OUTROS',
    address: cleanStr(body.address, 255) || undefined,
    city: cleanStr(body.city, 100) || undefined,
    state: cleanStr(body.state, 2) || undefined,
    operatingHours: parseOperatingHours(body.operatingHours),
    defaultPreparationTime: Number(body.defaultPreparationTime) > 0 ? Number(body.defaultPreparationTime) : 15,
    defaultEstimatedDeliveryMinutes:
      Number(body.defaultEstimatedDeliveryMinutes) > 0 ? Number(body.defaultEstimatedDeliveryMinutes) : 45,
    deliveryMode,
    deliveryCityFee: deliveryMode === 'WHOLE_CITY_FIXED' ? Math.max(0, Number(body.deliveryCityFee) || 0) : undefined,
    deliveryCity: cleanStr(body.deliveryCity, 100) || cleanStr(body.city, 100) || undefined,
    deliveryState: cleanStr(body.deliveryState, 2) || cleanStr(body.state, 2) || undefined,
    neighborhoodRows: deliveryMode === 'BY_NEIGHBORHOOD' ? parseNeighborhoodRows(body.neighborhoodRows) : undefined,
    menu: parseMenuInput(body),
    logoUrl: cleanStr(body.logoUrl, 1024) || undefined,
  }
}
