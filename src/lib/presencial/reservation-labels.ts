import type { MesaReservationStatus } from '@prisma/client'

export const RESERVATION_STATUS_LABEL: Record<MesaReservationStatus, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmada',
  SEATED: 'Na mesa',
  CANCELLED: 'Cancelada',
  NO_SHOW: 'Não compareceu',
}

export function reservationStatusClass(status: MesaReservationStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200'
    case 'PENDING':
      return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
    case 'SEATED':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
    case 'CANCELLED':
    case 'NO_SHOW':
      return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
    default:
      return 'bg-gray-100 text-gray-700'
  }
}
