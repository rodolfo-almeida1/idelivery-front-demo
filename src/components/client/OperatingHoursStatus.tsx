'use client'

import { Clock } from 'lucide-react'

interface OperatingHoursStatusProps {
  operatingStatus: {
    isOpen: boolean
    isDeliveryOpen?: boolean
    isPickupOpen?: boolean
    message?: string
    serviceModeMessage?: string
    nextOpenTime?: string
    openTime?: string
    closeTime?: string
  }
}

export function OperatingHoursStatus({ operatingStatus }: OperatingHoursStatusProps) {
  if (!operatingStatus) return null

  const { isOpen, message, isDeliveryOpen, isPickupOpen } = operatingStatus
  const modeSuffix =
    isOpen && isDeliveryOpen !== undefined && isPickupOpen !== undefined
      ? isDeliveryOpen && isPickupOpen
        ? ''
        : isDeliveryOpen
          ? ' · só delivery'
          : isPickupOpen
            ? ' · só retirada'
            : ''
      : ''

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
        isOpen
          ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
          : 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200'
      }`}
      title={message}
    >
      <span className={`w-2 h-2 rounded-full ${isOpen ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
      {isOpen ? `Aberto${modeSuffix}` : 'Fechado'}
    </div>
  )
}
