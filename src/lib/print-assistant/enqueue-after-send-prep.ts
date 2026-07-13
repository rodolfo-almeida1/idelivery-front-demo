import { prisma } from '@/lib/prisma/client'
import { enqueuePrintAssistantJob } from '@/lib/print-assistant/enqueue-job'

type SendPrepBatch = {
  orderNumber: string
  comandaItemIds: string[]
  station: string
}

type PrepStationRow = {
  slug: string
  name: string
  printerEnabled: boolean
}

export async function enqueuePrintJobsAfterSendPrep(
  tenantId: string,
  comandaId: string,
  batches: SendPrepBatch[],
  opts: {
    presencialImprimirComanda: boolean
    stations: PrepStationRow[]
  }
): Promise<void> {
  for (const batch of batches) {
    const station = opts.stations.find((s) => s.slug === batch.station)
    const itemIds = batch.comandaItemIds
    if (!itemIds.length) continue

    if (station?.printerEnabled) {
      await enqueuePrintAssistantJob(tenantId, {
        jobType: 'prep_station',
        comandaId,
        prepStationSlug: batch.station,
        stationLabel: station.name,
        itemIds,
        orderNumber: batch.orderNumber,
      })
      continue
    }

    if (opts.presencialImprimirComanda) {
      await enqueuePrintAssistantJob(tenantId, {
        jobType: 'comanda',
        comandaId,
        comandaType: 'cozinha',
        itemIds,
        prepStationSlug: batch.station,
      })
    }
  }
}

/** Enfileira impressão após envio à produção, se o assistente estiver ativo. */
export async function maybeEnqueuePrintAfterSalaoSend(
  tenantId: string,
  comandaId: string,
  batch: {
    orderNumber: string
    comandaItemIds?: string[]
    station: string
    stationLabel?: string
  }
): Promise<void> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      printAssistantEnabled: true,
      presencialImprimirComanda: true,
    },
  })
  if (tenant?.printAssistantEnabled !== true) return

  const itemIds = batch.comandaItemIds ?? []
  if (!itemIds.length) return

  const stations = await prisma.prepStation.findMany({
    where: { tenantId, isActive: true },
    select: { slug: true, name: true, printerEnabled: true },
  })

  const stationRow = stations.find((s) => s.slug === batch.station)
  await enqueuePrintJobsAfterSendPrep(tenantId, comandaId, [
    {
      orderNumber: batch.orderNumber,
      comandaItemIds: itemIds,
      station: batch.station,
    },
  ], {
    presencialImprimirComanda: tenant.presencialImprimirComanda === true,
    stations: stations.length
      ? stations.map((s) => ({
          slug: s.slug,
          name: s.name,
          printerEnabled: s.printerEnabled === true,
        }))
      : [
          {
            slug: batch.station,
            name: batch.stationLabel ?? batch.station,
            printerEnabled: false,
          },
        ],
  })
}
