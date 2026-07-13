import type { PrismaClient } from '@prisma/client'
import type { SalaoBalcaoComanda, SalaoMesaWithComanda, SalaoSnapshot } from '@/lib/presencial/types'
import { balcaoComandaDisplayLabel } from '@/lib/presencial/balcao-display'
import { buildSalaoSnapshotVersion } from '@/lib/presencial/salao-snapshot-version'

function summarizeComandaItems(
  items: {
    quantity: number
    kitchenStatus: string
    prepDestination?: string
    product?: { name: string }
  }[]
) {
  const draft = items.filter((i) => i.kitchenStatus === 'DRAFT')
  const ready = items.filter((i) => i.kitchenStatus === 'READY')
  return {
    itemsCount: items.reduce((acc, i) => acc + i.quantity, 0),
    draftItemsCount: draft.reduce((acc, i) => acc + i.quantity, 0),
    draftKitchenCount: draft
      .filter((i) => i.prepDestination === 'KITCHEN')
      .reduce((acc, i) => acc + i.quantity, 0),
    draftBarCount: draft
      .filter((i) => i.prepDestination === 'BAR')
      .reduce((acc, i) => acc + i.quantity, 0),
    readyItemsCount: ready.reduce((acc, i) => acc + i.quantity, 0),
    readyItems: ready.map((i) => ({
      name: i.product?.name ?? 'Item',
      quantity: i.quantity,
    })),
  }
}

export async function buildSalaoSnapshot(
  prisma: PrismaClient,
  tenantId: string
): Promise<SalaoSnapshot> {
  const now = new Date()
  const reservationWindowStart = new Date(now.getTime() - 30 * 60 * 1000)
  const reservationWindowEnd = new Date(now.getTime() + 4 * 60 * 60 * 1000)

  const [tenant, mesas, openComandas, upcomingReservations] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { presencialModoBalcao: true },
    }),
    prisma.mesa.findMany({
      where: { tenantId },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        zone: true,
        status: true,
        order: true,
        layoutX: true,
        layoutY: true,
        updatedAt: true,
      },
    }),
    prisma.comanda.findMany({
      where: { tenantId, status: 'OPEN' },
      select: {
        id: true,
        mesaId: true,
        total: true,
        subtotal: true,
        discount: true,
        createdAt: true,
        updatedAt: true,
        billRequestedAt: true,
        qrPendingAt: true,
        label: true,
        displayNumber: true,
        mesa: { select: { id: true, name: true } },
        items: {
          select: {
            quantity: true,
            kitchenStatus: true,
            prepDestination: true,
            product: { select: { name: true } },
          },
        },
      },
    }),
    prisma.mesaReservation.findMany({
      where: {
        tenantId,
        mesaId: { not: null },
        status: { in: ['PENDING', 'CONFIRMED'] },
        scheduledAt: { gte: reservationWindowStart, lte: reservationWindowEnd },
      },
      orderBy: { scheduledAt: 'asc' },
      select: {
        id: true,
        mesaId: true,
        guestName: true,
        partySize: true,
        scheduledAt: true,
        status: true,
      },
    }),
  ])

  const reservationByMesa = new Map<string, (typeof upcomingReservations)[number]>()
  for (const r of upcomingReservations) {
    if (r.mesaId && !reservationByMesa.has(r.mesaId)) {
      reservationByMesa.set(r.mesaId, r)
    }
  }

  const comandaByMesa = new Map<string, (typeof openComandas)[number]>()
  const balcaoComandas: SalaoBalcaoComanda[] = []
  const searchRows: SalaoSnapshot['searchRows'] = []

  for (const c of openComandas) {
    const counts = summarizeComandaItems(c.items)
    const summary = {
      id: c.id,
      mesaId: c.mesaId,
      label: c.label,
      displayNumber: c.displayNumber,
      total: c.total,
      subtotal: c.subtotal,
      discount: c.discount,
      ...counts,
      createdAt: c.createdAt.toISOString(),
      billRequestedAt: c.billRequestedAt?.toISOString() ?? null,
      qrPending: Boolean(c.qrPendingAt),
    }

    const productNames = c.items.map((i) => i.product.name).join(' ')
    const displayLabel = c.mesa
      ? c.mesa.name
      : balcaoComandaDisplayLabel({ id: c.id, label: c.label })
    const haystack = [displayLabel, c.label ?? '', productNames].join(' ').toLowerCase()

    searchRows.push({
      comandaId: c.id,
      mesaId: c.mesaId,
      mesaName: c.mesa?.name ?? null,
      label: c.label,
      haystack,
    })

    if (c.mesaId) {
      comandaByMesa.set(c.mesaId, c)
    } else {
      balcaoComandas.push({ ...summary, mesaName: null })
    }
  }

  balcaoComandas.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  )

  const zones = [
    ...new Set(
      mesas.map((m) => m.zone?.trim()).filter((z): z is string => Boolean(z))
    ),
  ].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  const mesasWithComanda: SalaoMesaWithComanda[] = mesas.map((m) => {
    const open = comandaByMesa.get(m.id)
    const upcoming = reservationByMesa.get(m.id)
    return {
      id: m.id,
      name: m.name,
      zone: m.zone,
      layoutX: m.layoutX,
      layoutY: m.layoutY,
      status: m.status as SalaoMesaWithComanda['status'],
      order: m.order,
      upcomingReservation: upcoming
        ? {
            id: upcoming.id,
            guestName: upcoming.guestName,
            partySize: upcoming.partySize,
            scheduledAt: upcoming.scheduledAt.toISOString(),
            status: upcoming.status,
          }
        : null,
      openComanda: open
        ? {
            id: open.id,
            mesaId: open.mesaId,
            label: open.label,
            total: open.total,
            subtotal: open.subtotal,
            discount: open.discount,
            ...summarizeComandaItems(open.items),
            createdAt: open.createdAt.toISOString(),
            billRequestedAt: open.billRequestedAt?.toISOString() ?? null,
            qrPending: Boolean(open.qrPendingAt),
          }
        : null,
    }
  })

  const versionPayload = {
    mesas: mesas.map((m) => ({
      id: m.id,
      status: m.status,
      zone: m.zone,
      u: m.updatedAt.getTime(),
    })),
    comandas: openComandas.map((c) => ({
      id: c.id,
      u: c.updatedAt.getTime(),
      bill: c.billRequestedAt?.getTime() ?? 0,
      qr: c.qrPendingAt?.getTime() ?? 0,
      items: c.items.map((i) => `${i.kitchenStatus}:${i.quantity}`),
    })),
  }

  return {
    mesas: mesasWithComanda,
    balcaoComandas,
    modoBalcao: tenant?.presencialModoBalcao ?? false,
    version: buildSalaoSnapshotVersion(versionPayload),
    searchRows,
    zones,
  }
}

/** Versão rápida para SSE (sem montar snapshot completo). */
export async function getSalaoSnapshotVersion(
  prisma: PrismaClient,
  tenantId: string
): Promise<string> {
  const [mesas, openComandas] = await Promise.all([
    prisma.mesa.findMany({
      where: { tenantId },
      select: { id: true, status: true, zone: true, updatedAt: true },
    }),
    prisma.comanda.findMany({
      where: { tenantId, status: 'OPEN' },
      select: {
        id: true,
        updatedAt: true,
        billRequestedAt: true,
        qrPendingAt: true,
        items: { select: { quantity: true, kitchenStatus: true } },
      },
    }),
  ])

  return buildSalaoSnapshotVersion({
    mesas: mesas.map((m) => ({
      id: m.id,
      status: m.status,
      zone: m.zone,
      u: m.updatedAt.getTime(),
    })),
    comandas: openComandas.map((c) => ({
      id: c.id,
      u: c.updatedAt.getTime(),
      bill: c.billRequestedAt?.getTime() ?? 0,
      qr: c.qrPendingAt?.getTime() ?? 0,
      items: c.items.map((i) => `${i.kitchenStatus}:${i.quantity}`),
    })),
  })
}
