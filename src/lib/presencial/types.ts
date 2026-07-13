/** Tipos compartilhados — PDV salão, app garçom e APIs presencial. */

export type MesaStatus = 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED'

export type SalaoMesaUpcomingReservation = {
  id: string
  guestName: string
  scheduledAt: string
  partySize: number
  status: string
}

export type SalaoMesaRow = {
  id: string
  name: string
  zone?: string | null
  status: MesaStatus
  order: number
  layoutX?: number | null
  layoutY?: number | null
  upcomingReservation?: SalaoMesaUpcomingReservation | null
}

export type SalaoOpenComandaSummary = {
  id: string
  mesaId: string | null
  label?: string | null
  displayNumber?: number | null
  total: number
  subtotal: number
  discount: number
  itemsCount: number
  createdAt: string
  billRequestedAt: string | null
  qrPending: boolean
  draftItemsCount: number
  draftKitchenCount: number
  draftBarCount: number
  readyItemsCount: number
  readyItems: Array<{ name: string; quantity: number }>
}

export type SalaoSearchRow = {
  comandaId: string
  mesaId: string | null
  mesaName: string | null
  label: string | null
  haystack: string
}

export type SalaoMesaWithComanda = SalaoMesaRow & {
  openComanda: SalaoOpenComandaSummary | null
}

export type SalaoBalcaoComanda = SalaoOpenComandaSummary & {
  mesaName: null
}

export type SalaoSnapshot = {
  mesas: SalaoMesaWithComanda[]
  balcaoComandas: SalaoBalcaoComanda[]
  modoBalcao: boolean
  /** Muda quando mesas/comandas/itens mudam — usado no SSE. */
  version: string
  searchRows: SalaoSearchRow[]
  /** Zonas distintas cadastradas nas mesas (para filtro no mapa). */
  zones: string[]
}

export type ComandaItemKitchenStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'CANCELLED'

export type ComandaPaymentRow = {
  id: string
  amount: number
  method: string
  notes: string | null
  receivedByName: string | null
  createdAt: string
}

export type SalaoPrepDestination = 'NONE' | 'KITCHEN' | 'BAR'

export type SalaoComandaItem = {
  id: string
  quantity: number
  unitPrice: number
  totalPrice: number
  notes?: string | null
  prepDestination?: SalaoPrepDestination
  prepStationSlug?: string | null
  prepStationName?: string | null
  kitchenStatus?: ComandaItemKitchenStatus
  sentToKitchenAt?: string | null
  kitchenPrintedAt?: string | null
  createdAt?: string
  product?: { id: string; name: string; image?: string | null } | null
}

export type SalaoComandaDetail = {
  id: string
  displayNumber?: number | null
  label?: string | null
  guestCount?: number | null
  serviceFeePct?: number | null
  serviceFeeAmt?: number
  status: string
  subtotal: number
  discount: number
  total: number
  closedAt: string | null
  createdAt: string
  billRequestedAt: string | null
  mesa: { id: string; name: string; status?: MesaStatus } | null
  items: SalaoComandaItem[]
  payments?: ComandaPaymentRow[]
  amountPaid?: number
  balanceDue?: number
}

export type SalaoCatalogProduct = {
  id: string
  name: string
  price: number
  image?: string | null
  /** Lançamento com 1 toque (+1/+2 ou Enter); false = só aviso de personalizar */
  quickAdd: boolean
}

export type SalaoCatalogCategory = {
  id: string
  name: string
  pizzaMultiFlavorEnabled?: boolean
  products: SalaoCatalogProduct[]
}
