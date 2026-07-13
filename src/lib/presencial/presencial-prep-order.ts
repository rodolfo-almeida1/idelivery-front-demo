import { OrderSource, OrderStatus, OrderType, Prisma, type SalaoPrepDestination } from '@prisma/client'
import type { ComandaItemKitchenStatus } from '@prisma/client'

/** Slug de estação de preparo: legado ("kitchen"|"bar") ou dinâmico (qualquer slug). */
export type SalaoPrepStation = string

/** @deprecated Preferir string dinâmica; mantido para compatibilidade de código legado. */
export type LegacySalaoPrepStation = 'kitchen' | 'bar'

/** Prefixo universal para pedidos de preparo presencial. */
export const PRESENCIAL_PREP_ORDER_PREFIX = 'presencial-prep:'
/** @deprecated usar PRESENCIAL_PREP_ORDER_PREFIX */
export const PRESENCIAL_KITCHEN_ORDER_PREFIX = 'presencial-kitchen:'
/** @deprecated usar PRESENCIAL_PREP_ORDER_PREFIX */
export const PRESENCIAL_BAR_ORDER_PREFIX = 'presencial-bar:'

export function buildPresencialPrepExternalOrderId(
  station: SalaoPrepStation,
  comandaId: string,
  batchId: string
): string {
  return `${PRESENCIAL_PREP_ORDER_PREFIX}${station}:${comandaId}:${batchId}`
}

export function isPresencialPrepOrder(externalOrderId: string | null | undefined): boolean {
  if (typeof externalOrderId !== 'string') return false
  return (
    externalOrderId.startsWith(PRESENCIAL_PREP_ORDER_PREFIX) ||
    externalOrderId.startsWith(PRESENCIAL_KITCHEN_ORDER_PREFIX) ||
    externalOrderId.startsWith(PRESENCIAL_BAR_ORDER_PREFIX)
  )
}

/** @deprecated */
export function isPresencialKitchenOrder(externalOrderId: string | null | undefined): boolean {
  if (typeof externalOrderId !== 'string') return false
  if (externalOrderId.startsWith(PRESENCIAL_KITCHEN_ORDER_PREFIX)) return true
  if (externalOrderId.startsWith(PRESENCIAL_PREP_ORDER_PREFIX)) {
    const slug = externalOrderId.slice(PRESENCIAL_PREP_ORDER_PREFIX.length).split(':')[0]
    return slug === 'kitchen'
  }
  return false
}

/** @deprecated */
export function isPresencialBarOrder(externalOrderId: string | null | undefined): boolean {
  if (typeof externalOrderId !== 'string') return false
  if (externalOrderId.startsWith(PRESENCIAL_BAR_ORDER_PREFIX)) return true
  if (externalOrderId.startsWith(PRESENCIAL_PREP_ORDER_PREFIX)) {
    const slug = externalOrderId.slice(PRESENCIAL_PREP_ORDER_PREFIX.length).split(':')[0]
    return slug === 'bar'
  }
  return false
}

/** Extrai o slug da estação do externalOrderId. */
export function parsePresencialPrepStation(
  externalOrderId: string | null | undefined
): SalaoPrepStation | null {
  if (typeof externalOrderId !== 'string') return null
  if (externalOrderId.startsWith(PRESENCIAL_PREP_ORDER_PREFIX)) {
    return externalOrderId.slice(PRESENCIAL_PREP_ORDER_PREFIX.length).split(':')[0] ?? null
  }
  if (externalOrderId.startsWith(PRESENCIAL_KITCHEN_ORDER_PREFIX)) return 'kitchen'
  if (externalOrderId.startsWith(PRESENCIAL_BAR_ORDER_PREFIX)) return 'bar'
  return null
}

/** Extrai o comandaId do externalOrderId (qualquer formato). */
export function parsePresencialKitchenComandaId(externalOrderId: string): string | null {
  if (externalOrderId.startsWith(PRESENCIAL_PREP_ORDER_PREFIX)) {
    // formato: presencial-prep:{station}:{comandaId}:{batchId}
    const parts = externalOrderId.slice(PRESENCIAL_PREP_ORDER_PREFIX.length).split(':')
    return parts[1] ?? null
  }
  // legado: presencial-kitchen:{comandaId}:{batchId}
  const legacyPrefix = externalOrderId.startsWith(PRESENCIAL_BAR_ORDER_PREFIX)
    ? PRESENCIAL_BAR_ORDER_PREFIX
    : PRESENCIAL_KITCHEN_ORDER_PREFIX
  if (!externalOrderId.startsWith(legacyPrefix)) return null
  const rest = externalOrderId.slice(legacyPrefix.length)
  const colon = rest.indexOf(':')
  return colon > 0 ? rest.slice(0, colon) : null
}

/** Destino legado (enum) a partir do slug. */
export function prepStationToDestination(station: SalaoPrepStation): SalaoPrepDestination {
  if (station === 'bar') return 'BAR'
  if (station === 'kitchen') return 'KITCHEN'
  return 'NONE'
}

/** @deprecated */
export function prepStationPrefix(station: SalaoPrepStation): string {
  if (station === 'bar') return PRESENCIAL_BAR_ORDER_PREFIX
  if (station === 'kitchen') return PRESENCIAL_KITCHEN_ORDER_PREFIX
  return `${PRESENCIAL_PREP_ORDER_PREFIX}${station}:`
}

async function getNextOrderNumber(tx: Prisma.TransactionClient, tenantId: string): Promise<string> {
  const last = await tx.order.findFirst({
    where: { tenantId },
    orderBy: { createdAt: 'desc' },
    select: { orderNumber: true },
  })
  const num = last?.orderNumber ? parseInt(last.orderNumber.replace(/\D/g, ''), 10) || 0 : 0
  return String(num + 1).padStart(4, '0')
}

export type SendComandaPrepResult = {
  orderId: string
  orderNumber: string
  itemsSent: number
  comandaItemIds: string[]
  station: SalaoPrepStation
}

/**
 * Marca itens DRAFT da estação informada como SENT e cria pedido PREPARING no KDS.
 * Filtra por prepStationSlug quando disponível; cai no prepDestination legado.
 */
export async function sendComandaItemsToPrepStation(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string
    comandaId: string
    station: SalaoPrepStation
    waiterId?: string | null
    onlyComandaItemIds?: string[]
    /**
     * Garçom selecionou itens e estação no app — envia os DRAFT escolhidos
     * mesmo sem prepStationSlug/prepDestination configurados no cardápio.
     */
    trustExplicitSelection?: boolean
    /** Nome exibido no KDS e nos logs (ex.: "Churrasqueira"). Usa station se omitido. */
    stationLabel?: string
  }
): Promise<SendComandaPrepResult> {
  const prepDestination = prepStationToDestination(input.station)
  const explicitIds = input.onlyComandaItemIds?.length ? input.onlyComandaItemIds : undefined
  const trustExplicit = Boolean(input.trustExplicitSelection && explicitIds?.length)

  // Filtro: prefere prepStationSlug; inclui legado prepDestination para itens antigos
  const stationFilter: Prisma.ComandaItemWhereInput =
    input.station === 'kitchen' || input.station === 'bar'
      ? {
          OR: [
            { prepStationSlug: input.station },
            { prepStationSlug: null, prepDestination },
          ],
        }
      : { prepStationSlug: input.station }

  const draftWhere: Prisma.ComandaItemWhereInput = {
    kitchenStatus: 'DRAFT',
    ...(explicitIds ? { id: { in: explicitIds } } : {}),
    ...(trustExplicit ? {} : stationFilter),
  }

  const comanda = await tx.comanda.findFirst({
    where: { id: input.comandaId, tenantId: input.tenantId, status: 'OPEN' },
    include: {
      mesa: { select: { id: true, name: true } },
      items: {
        where: draftWhere,
        include: { product: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  if (!comanda) throw new Error('COMANDA_NOT_FOUND')
  if (comanda.items.length === 0) throw new Error('NO_DRAFT_ITEMS')

  const now = new Date()
  const batchId = `b${now.getTime()}`
  const itemIds = comanda.items.map((i) => i.id)

  await tx.comandaItem.updateMany({
    where: { id: { in: itemIds }, comandaId: comanda.id },
    data: {
      kitchenStatus: 'SENT',
      sentToKitchenAt: now,
    },
  })

  const subtotal = comanda.items.reduce((s, i) => s + i.totalPrice, 0)
  const mesaLabel = comanda.mesa?.name ? `Mesa ${comanda.mesa.name}` : 'Balcão'
  const stationLabel = input.stationLabel ?? input.station
  const orderNumber = await getNextOrderNumber(tx, input.tenantId)
  const externalOrderId = buildPresencialPrepExternalOrderId(
    input.station,
    comanda.id,
    batchId
  )

  const order = await tx.order.create({
    data: {
      tenantId: input.tenantId,
      orderNumber,
      status: OrderStatus.PREPARING,
      type: OrderType.DINE_IN,
      orderSource: OrderSource.PRESENCIAL,
      externalOrderId,
      externalPayload: {
        kind: 'presencial_prep_batch',
        station: input.station,
        stationLabel,
        comandaId: comanda.id,
        mesaId: comanda.mesaId,
        mesaName: comanda.mesa?.name ?? null,
        comandaItemIds: itemIds,
        batchId,
      },
      subtotal,
      deliveryFee: 0,
      discount: 0,
      total: subtotal,
      customerName: mesaLabel,
      paymentStatus: 'pending',
      internalNotes: `Rodada ${stationLabel} — comanda ${comanda.id}`,
      items: {
        create: comanda.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          notes: item.notes,
        })),
      },
    },
    select: { id: true, orderNumber: true },
  })

  await tx.orderStatusHistory.create({
    data: {
      orderId: order.id,
      status: OrderStatus.PREPARING,
      changedBy: input.waiterId ? `waiter:${input.waiterId}` : 'presencial',
      notes: `Salão ${mesaLabel} — enviado à ${stationLabel}`,
    },
  })

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    itemsSent: comanda.items.length,
    comandaItemIds: itemIds,
    station: input.station,
  }
}

/** @deprecated Use sendComandaItemsToPrepStation(..., { station: 'kitchen' }) */
export async function sendComandaItemsToKitchen(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string
    comandaId: string
    waiterId?: string | null
    onlyComandaItemIds?: string[]
  }
) {
  const r = await sendComandaItemsToPrepStation(tx, {
    ...input,
    station: 'kitchen',
    trustExplicitSelection: Boolean(input.onlyComandaItemIds?.length),
  })
  return {
    orderId: r.orderId,
    orderNumber: r.orderNumber,
    itemsSent: r.itemsSent,
    comandaItemIds: r.comandaItemIds,
  }
}

export async function syncComandaItemsKitchenStatus(
  tx: Prisma.TransactionClient,
  comandaItemIds: string[],
  status: ComandaItemKitchenStatus
) {
  if (!comandaItemIds.length) return
  await tx.comandaItem.updateMany({
    where: { id: { in: comandaItemIds } },
    data: { kitchenStatus: status },
  })
  const row = await tx.comandaItem.findFirst({
    where: { id: comandaItemIds[0] },
    select: { comandaId: true },
  })
  if (row) {
    await tx.comanda.update({
      where: { id: row.comandaId },
      data: { updatedAt: new Date() },
    })
  }
}

/** Ao fechar comanda, encerra pedidos de preparo ainda abertos desta comanda (todas estações). */
export async function closePresencialPrepOrdersForComanda(
  tx: Prisma.TransactionClient,
  tenantId: string,
  comandaId: string
) {
  // Novo formato + legado
  const prefixes = [
    `${PRESENCIAL_PREP_ORDER_PREFIX}`,    // presencial-prep:*:{comandaId}:*  — busca por contains
    `${PRESENCIAL_KITCHEN_ORDER_PREFIX}${comandaId}:`,
    `${PRESENCIAL_BAR_ORDER_PREFIX}${comandaId}:`,
  ]

  // Legado: por prefixo exato de comandaId
  for (const prefix of prefixes.slice(1)) {
    await tx.order.updateMany({
      where: {
        tenantId,
        externalOrderId: { startsWith: prefix },
        status: { in: [OrderStatus.PREPARING, OrderStatus.READY] },
      },
      data: { status: OrderStatus.DELIVERED, deliveredAt: new Date() },
    })
  }

  // Novo formato: busca por comandaId dentro do externalOrderId
  await tx.order.updateMany({
    where: {
      tenantId,
      externalOrderId: { contains: `:${comandaId}:` },
      status: { in: [OrderStatus.PREPARING, OrderStatus.READY] },
    },
    data: { status: OrderStatus.DELIVERED, deliveredAt: new Date() },
  })
}

/** @deprecated */
export async function closePresencialKitchenOrdersForComanda(
  tx: Prisma.TransactionClient,
  tenantId: string,
  comandaId: string
) {
  return closePresencialPrepOrdersForComanda(tx, tenantId, comandaId)
}
