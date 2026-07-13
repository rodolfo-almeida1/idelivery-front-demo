import type { Prisma } from '@prisma/client'

import { prisma } from '@/lib/prisma/client'
import { ensureComandaDisplayNumber } from '@/lib/presencial/comanda-display-number'
import { enrichComandaBilling } from '@/lib/presencial/comanda-billing'
import { prepStationSlugLabel } from '@/lib/presencial/resolve-prep-destination'

export const comandaDetailInclude = {
  mesa: { select: { id: true, name: true, status: true } },
  items: {
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      totalPrice: true,
      notes: true,
      prepDestination: true,
      prepStationSlug: true,
      kitchenStatus: true,
      sentToKitchenAt: true,
      kitchenPrintedAt: true,
      createdAt: true,
      product: { select: { id: true, name: true, image: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
  payments: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.ComandaInclude

type ComandaRow = Prisma.ComandaGetPayload<{ include: typeof comandaDetailInclude }>

export function serializeComandaForApi(row: ComandaRow) {
  const subtotal = row.items.reduce((s, i) => s + i.totalPrice, 0)
  return enrichComandaBilling(
    {
      ...row,
      subtotal,
    },
    row.payments
  )
}

function resolvePrepStationName(
  slug: string | null | undefined,
  stationNames: Record<string, string>
): string | null {
  if (!slug) return null
  return stationNames[slug] ?? prepStationSlugLabel(slug)
}

export async function loadComandaDetailForApi(tenantId: string, id: string) {
  const stationRows = await prisma.prepStation.findMany({
    where: { tenantId, isActive: true },
    select: { slug: true, name: true },
  })
  const stationNames = Object.fromEntries(stationRows.map((s) => [s.slug, s.name]))

  const row = await prisma.$transaction(async (tx) => {
    const found = await tx.comanda.findFirst({
      where: { id, tenantId },
      include: comandaDetailInclude,
    })
    if (!found) return null
    if (found.status === 'OPEN' && found.displayNumber == null) {
      await ensureComandaDisplayNumber(tx, tenantId, found.id)
      const dn = await tx.comanda.findUnique({
        where: { id: found.id },
        select: { displayNumber: true },
      })
      found.displayNumber = dn?.displayNumber ?? null
    }
    return found
  })
  if (!row) return null
  const serialized = serializeComandaForApi(row)
  return {
    ...serialized,
    items: serialized.items.map((item) => ({
      ...item,
      prepStationName: resolvePrepStationName(item.prepStationSlug, stationNames),
    })),
  }
}
