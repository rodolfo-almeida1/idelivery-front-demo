import type { SalaoBalcaoComanda, SalaoMesaWithComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { balcaoComandaDisplayLabel } from '@/lib/presencial/balcao-display'

/** Minutos com comanda aberta e sem itens antes de alertar. */
export const SALAO_EMPTY_COMANDA_MINUTES = 10

export type SalaoAlertKind =
  | 'empty_comanda'
  | 'kitchen_ready'
  | 'qr_pending'
  | 'bill_requested'
  | 'reservation_soon'

export type SalaoAlert = {
  id: string
  kind: SalaoAlertKind
  severity: 'warning' | 'info'
  message: string
  comandaId: string
  mesaId: string | null
  mesaName: string | null
}

type ComandaLike = {
  id: string
  mesaId: string | null
  itemsCount: number
  draftItemsCount: number
  draftKitchenCount?: number
  draftBarCount?: number
  readyItemsCount: number
  createdAt: string
  billRequestedAt: string | null
  qrPending?: boolean
}

function comandaLabel(
  c: ComandaLike,
  mesaName: string | null,
  balcaoLabel?: string | null
): string {
  if (mesaName) return mesaName
  if (balcaoLabel) return balcaoLabel
  return `Comanda ${c.id.slice(-4).toUpperCase()}`
}

function alertsForComanda(
  c: ComandaLike,
  mesaName: string | null,
  balcaoLabelText: string | null,
  now: number
): SalaoAlert[] {
  const out: SalaoAlert[] = []
  const label = comandaLabel(c, mesaName, balcaoLabelText)
  const openedMs = new Date(c.createdAt).getTime()
  const minutesOpen = (now - openedMs) / 60_000

  if (c.itemsCount === 0 && minutesOpen >= SALAO_EMPTY_COMANDA_MINUTES) {
    out.push({
      id: `${c.id}-empty`,
      kind: 'empty_comanda',
      severity: 'warning',
      message: `${label}: aberta há ${Math.floor(minutesOpen)} min sem itens`,
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName,
    })
  }

  if (c.readyItemsCount > 0) {
    out.push({
      id: `${c.id}-ready`,
      kind: 'kitchen_ready',
      severity: 'info',
      message: `${label}: ${c.readyItemsCount} item(ns) pronto(s) na cozinha`,
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName,
    })
  }

  if (c.qrPending) {
    out.push({
      id: `${c.id}-qr`,
      kind: 'qr_pending',
      severity: 'warning',
      message: `${label}: pedido pelo QR aguardando confirmação`,
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName,
    })
  } else if (c.draftItemsCount > 0) {
    const dk = c.draftKitchenCount ?? c.draftItemsCount
    const db = c.draftBarCount ?? 0
    const detail =
      dk > 0 && db > 0
        ? `${dk} cozinha, ${db} copa`
        : db > 0
          ? `${db} copa`
          : `${dk} cozinha`
    out.push({
      id: `${c.id}-draft`,
      kind: 'qr_pending',
      severity: 'info',
      message: `${label}: ${detail} aguardando envio`,
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName,
    })
  }

  if (c.billRequestedAt) {
    out.push({
      id: `${c.id}-bill`,
      kind: 'bill_requested',
      severity: 'warning',
      message: `${label}: pediu a conta`,
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName,
    })
  }

  return out
}

export function computeSalaoAlerts(snapshot: SalaoSnapshot, now = Date.now()): SalaoAlert[] {
  const alerts: SalaoAlert[] = []

  for (const mesa of snapshot.mesas) {
    if (mesa.upcomingReservation && !mesa.openComanda) {
      const at = new Date(mesa.upcomingReservation.scheduledAt).getTime()
      const mins = Math.round((at - now) / 60_000)
      alerts.push({
        id: `${mesa.id}-res`,
        kind: 'reservation_soon',
        severity: mins <= 15 ? 'warning' : 'info',
        message: `${mesa.name}: reserva ${mesa.upcomingReservation.guestName}${
          mins >= 0 ? ` em ${mins} min` : ''
        }`,
        comandaId: '',
        mesaId: mesa.id,
        mesaName: mesa.name,
      })
    }
    if (!mesa.openComanda) continue
    alerts.push(
      ...alertsForComanda(
        mesa.openComanda as ComandaLike,
        mesa.name,
        null,
        now
      )
    )
  }

  for (const c of snapshot.balcaoComandas) {
    alerts.push(
      ...alertsForComanda(
        c as ComandaLike,
        null,
        balcaoComandaDisplayLabel(c),
        now
      )
    )
  }

  const order: Record<SalaoAlertKind, number> = {
    bill_requested: 0,
    reservation_soon: 1,
    kitchen_ready: 2,
    qr_pending: 3,
    empty_comanda: 4,
  }
  return alerts.sort((a, b) => order[a.kind] - order[b.kind])
}

export function mesaIdsMatchingSalaoSearch(
  snapshot: SalaoSnapshot,
  query: string
): Set<string> | null {
  const q = query.trim().toLowerCase()
  if (!q) return null

  const mesaIds = new Set<string>()
  const comandaIds = new Set<string>()

  for (const row of snapshot.searchRows) {
    if (!row.haystack.includes(q)) continue
    if (row.mesaId) mesaIds.add(row.mesaId)
    comandaIds.add(row.comandaId)
  }

  return mesaIds
}

export function balcaoComandaIdsMatchingSalaoSearch(
  snapshot: SalaoSnapshot,
  query: string
): Set<string> | null {
  const q = query.trim().toLowerCase()
  if (!q) return null

  const ids = new Set<string>()
  for (const row of snapshot.searchRows) {
    if (!row.haystack.includes(q)) continue
    if (!row.mesaId) ids.add(row.comandaId)
  }
  return ids
}

export function filterMesasForSearch(
  mesas: SalaoMesaWithComanda[],
  snapshot: SalaoSnapshot,
  query: string
): SalaoMesaWithComanda[] {
  const q = query.trim().toLowerCase()
  if (!q) return mesas
  const fromRows = mesaIdsMatchingSalaoSearch(snapshot, query)
  return mesas.filter(
    (m) => m.name.toLowerCase().includes(q) || (fromRows?.has(m.id) ?? false)
  )
}

export function filterBalcaoForSearch(
  comandas: SalaoBalcaoComanda[],
  snapshot: SalaoSnapshot,
  query: string
): SalaoBalcaoComanda[] {
  const q = query.trim().toLowerCase()
  if (!q) return comandas
  const fromRows = balcaoComandaIdsMatchingSalaoSearch(snapshot, query)
  return comandas.filter(
    (c) =>
      (fromRows?.has(c.id) ?? false) ||
      balcaoComandaDisplayLabel(c).toLowerCase().includes(q)
  )
}
