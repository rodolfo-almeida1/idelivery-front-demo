import type { MesaReservationStatus } from '@prisma/client'

export type MesaReservationRow = {
  id: string
  guestName: string
  guestPhone: string | null
  partySize: number
  scheduledAt: string
  notes: string | null
  status: MesaReservationStatus
  seatedAt: string | null
  mesaId: string | null
  mesa: { id: string; name: string; zone: string | null } | null
  createdAt: string
  updatedAt: string
}
