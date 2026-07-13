export type PrintAssistantJobType = 'order' | 'comanda' | 'day_closing' | 'prep_station' | 'device_test'

export type PrintAssistantJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

export type PrintAssistantPollJob = {
  jobId: string
  jobType: PrintAssistantJobType
  createdAt: string
  orderId?: string | null
  orderNumber?: string | null
  target?: string | null
  reason?: string | null
  comandaId?: string | null
  comandaType?: string | null
  prepStationSlug?: string | null
  itemIds?: string[] | null
  closingDate?: string | null
  label: string
}

export type EnqueueOrderJobInput = {
  jobType: 'order'
  orderId: string
  orderNumber: string
  target: 'merchant' | 'kitchen' | 'both'
  reason: 'new_order' | 'production' | 'manual'
}

export type EnqueueComandaJobInput = {
  jobType: 'comanda'
  comandaId: string
  comandaType: 'conta' | 'cozinha'
  itemIds?: string[]
  prepStationSlug?: string
}

export type EnqueueDayClosingJobInput = {
  jobType: 'day_closing'
  closingDate: string
}

export type EnqueuePrepStationJobInput = {
  jobType: 'prep_station'
  comandaId: string
  prepStationSlug: string
  stationLabel?: string
  itemIds: string[]
  orderNumber?: string
}

export type EnqueueDeviceTestJobInput = {
  jobType: 'device_test'
  deviceId: string
  ticketTarget: 'merchant' | 'kitchen'
}

export type EnqueuePrintJobInput =
  | EnqueueOrderJobInput
  | EnqueueComandaJobInput
  | EnqueueDayClosingJobInput
  | EnqueuePrepStationJobInput
  | EnqueueDeviceTestJobInput
