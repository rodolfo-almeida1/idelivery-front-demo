import { prisma } from '@/lib/prisma/client'
import { coalesceProductionEnqueueInput } from '@/lib/print-assistant/coalesce-production-job'
import type {
  EnqueueOrderJobInput,
  EnqueuePrintJobInput,
  PrintAssistantPollJob,
} from '@/lib/print-assistant/job-types'

async function findReceiveJobTargetForOrder(
  tenantId: string,
  orderId: string
): Promise<string | null> {
  const row = await prisma.printAssistantJob.findFirst({
    where: {
      tenantId,
      orderId,
      jobType: 'order',
      reason: 'new_order',
      status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] },
    },
    select: { target: true },
    orderBy: { createdAt: 'desc' },
  })
  return row?.target ?? null
}

async function normalizeOrderJobInput(
  tenantId: string,
  input: EnqueueOrderJobInput
): Promise<EnqueueOrderJobInput | null> {
  if (input.reason !== 'production') return input
  const receiveTarget = await findReceiveJobTargetForOrder(tenantId, input.orderId)
  return coalesceProductionEnqueueInput(input, receiveTarget)
}

export function buildPrintJobDedupeKey(input: EnqueuePrintJobInput): string {
  switch (input.jobType) {
    case 'order':
      return `order:${input.orderId}:${input.target}:${input.reason}`
    case 'comanda': {
      const items = (input.itemIds ?? []).slice().sort().join(',')
      const station = input.prepStationSlug ?? ''
      return `comanda:${input.comandaId}:${input.comandaType}:${station}:${items}`
    }
    case 'day_closing':
      return `day_closing:${input.closingDate}`
    case 'prep_station': {
      const items = input.itemIds.slice().sort().join(',')
      return `prep:${input.comandaId}:${input.prepStationSlug}:${items}`
    }
    case 'device_test':
      return `device_test:${input.deviceId}:${Date.now()}`
    default:
      return `unknown:${Date.now()}`
  }
}

function jobLabel(input: EnqueuePrintJobInput): string {
  switch (input.jobType) {
    case 'order':
      return `Pedido #${input.orderNumber}`
    case 'comanda':
      return input.comandaType === 'conta' ? 'Conta da mesa' : 'Rodada cozinha'
    case 'day_closing':
      return `Fechamento ${input.closingDate}`
    case 'prep_station':
      return input.orderNumber
        ? `${input.stationLabel ?? input.prepStationSlug} #${input.orderNumber}`
        : `${input.stationLabel ?? input.prepStationSlug}`
    case 'device_test':
      return 'Teste de impressora'
    default:
      return 'Impressão'
  }
}

export function serializePrintJobForPoll(
  row: {
    id: string
    jobType: string
    createdAt: Date
    orderId: string | null
    orderNumber: string | null
    target: string | null
    reason: string | null
    comandaId: string | null
    comandaType: string | null
    prepStationSlug: string | null
    itemIds: unknown
    closingDate: string | null
  },
  label?: string
): PrintAssistantPollJob {
  const itemIds = Array.isArray(row.itemIds)
    ? row.itemIds.filter((id): id is string => typeof id === 'string')
    : null

  return {
    jobId: row.id,
    jobType: row.jobType as PrintAssistantPollJob['jobType'],
    createdAt: row.createdAt.toISOString(),
    orderId: row.orderId,
    orderNumber: row.orderNumber,
    target: row.target,
    reason: row.reason,
    comandaId: row.comandaId,
    comandaType: row.comandaType,
    prepStationSlug: row.prepStationSlug,
    itemIds,
    closingDate: row.closingDate,
    label: label ?? (row.orderNumber ? `Pedido #${row.orderNumber}` : row.jobType),
  }
}

export async function enqueuePrintAssistantJob(
  tenantId: string,
  input: EnqueuePrintJobInput
): Promise<{ jobId: string; created: boolean }> {
  if (input.jobType === 'order') {
    const normalized = await normalizeOrderJobInput(tenantId, input)
    if (!normalized) {
      return { jobId: '', created: false }
    }
    input = normalized
  }

  const dedupeKey = buildPrintJobDedupeKey(input)

  const existing = await prisma.printAssistantJob.findUnique({
    where: { tenantId_dedupeKey: { tenantId, dedupeKey } },
    select: { id: true, status: true },
  })

  if (existing?.status === 'PENDING') {
    return { jobId: existing.id, created: false }
  }

  if (existing?.status === 'COMPLETED') {
    if (input.jobType === 'order' && input.reason === 'manual') {
      const updated = await prisma.printAssistantJob.update({
        where: { id: existing.id },
        data: {
          status: 'PENDING',
          completedAt: null,
          orderId: input.orderId,
          orderNumber: input.orderNumber,
          target: input.target,
          reason: input.reason,
        },
        select: { id: true },
      })
      return { jobId: updated.id, created: true }
    }
    return { jobId: existing.id, created: false }
  }

  const data = {
    tenantId,
    jobType: input.jobType,
    dedupeKey,
    status: 'PENDING' as const,
    orderId:
      input.jobType === 'device_test'
        ? input.deviceId
        : input.jobType === 'order'
          ? input.orderId
          : null,
    orderNumber:
      input.jobType === 'device_test'
        ? 'TESTE'
        : input.jobType === 'order'
          ? input.orderNumber
          : input.jobType === 'prep_station'
            ? input.orderNumber ?? null
            : null,
    target:
      input.jobType === 'device_test'
        ? input.ticketTarget
        : input.jobType === 'order'
          ? input.target
          : null,
    reason:
      input.jobType === 'order'
        ? input.reason
        : input.jobType === 'device_test'
          ? 'manual'
          : null,
    comandaId:
      input.jobType === 'comanda' || input.jobType === 'prep_station' ? input.comandaId : null,
    comandaType: input.jobType === 'comanda' ? input.comandaType : null,
    prepStationSlug:
      input.jobType === 'prep_station'
        ? input.prepStationSlug
        : input.jobType === 'comanda'
          ? input.prepStationSlug ?? null
          : null,
    itemIds:
      input.jobType === 'comanda' && input.itemIds?.length
        ? input.itemIds
        : input.jobType === 'prep_station'
          ? input.itemIds
          : undefined,
    closingDate: input.jobType === 'day_closing' ? input.closingDate : null,
  }

  if (input.jobType === 'device_test') {
    const created = await prisma.printAssistantJob.create({
      data,
      select: { id: true },
    })
    return { jobId: created.id, created: true }
  }

  if (existing) {
    const updated = await prisma.printAssistantJob.update({
      where: { id: existing.id },
      data: { ...data, completedAt: null },
      select: { id: true },
    })
    return { jobId: updated.id, created: false }
  }

  const created = await prisma.printAssistantJob.create({
    data,
    select: { id: true },
  })
  return { jobId: created.id, created: true }
}

export async function listPendingPrintJobs(
  tenantId: string,
  _since?: Date,
  limit = 50
): Promise<PrintAssistantPollJob[]> {
  const rows = await prisma.printAssistantJob.findMany({
    where: {
      tenantId,
      status: 'PENDING',
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
  })

  return rows.map((row) => {
    let label: string | undefined
    if (row.jobType === 'comanda') {
      label = row.comandaType === 'conta' ? 'Conta da mesa' : 'Rodada cozinha'
    } else if (row.jobType === 'day_closing') {
      label = `Fechamento ${row.closingDate ?? ''}`
    } else if (row.jobType === 'prep_station') {
      label = row.prepStationSlug
        ? `${row.prepStationSlug}${row.orderNumber ? ` #${row.orderNumber}` : ''}`
        : 'Estação'
    } else if (row.jobType === 'device_test') {
      label = 'Teste de impressora'
    }
    return serializePrintJobForPoll(row, label)
  })
}

/** Reserva job para um único Assistente (evita impressão duplicada em 2 PCs). */
export async function claimPrintAssistantJob(
  tenantId: string,
  jobId: string
): Promise<boolean> {
  const result = await prisma.printAssistantJob.updateMany({
    where: { id: jobId, tenantId, status: 'PENDING' },
    data: { status: 'PROCESSING' },
  })
  return result.count === 1
}

export async function failPrintAssistantJob(
  tenantId: string,
  jobId: string
): Promise<boolean> {
  const job = await prisma.printAssistantJob.findFirst({
    where: { id: jobId, tenantId },
    select: { id: true, status: true },
  })
  if (!job || (job.status !== 'PENDING' && job.status !== 'PROCESSING')) return false

  await prisma.printAssistantJob.update({
    where: { id: jobId },
    data: { status: 'FAILED', completedAt: new Date() },
  })
  return true
}

export async function completePrintAssistantJob(
  tenantId: string,
  jobId: string
): Promise<boolean> {
  const job = await prisma.printAssistantJob.findFirst({
    where: { id: jobId, tenantId },
  })
  if (!job || job.status === 'COMPLETED' || job.status === 'FAILED') return false
  if (job.status !== 'PENDING' && job.status !== 'PROCESSING') return false

  await prisma.printAssistantJob.update({
    where: { id: jobId },
    data: { status: 'COMPLETED', completedAt: new Date() },
  })

  const itemIds = Array.isArray(job.itemIds)
    ? job.itemIds.filter((id): id is string => typeof id === 'string')
    : []

  if (
    itemIds.length > 0 &&
    job.comandaId &&
    (job.jobType === 'comanda' && job.comandaType === 'cozinha' || job.jobType === 'prep_station')
  ) {
    await prisma.comandaItem.updateMany({
      where: { id: { in: itemIds }, comandaId: job.comandaId },
      data: { kitchenPrintedAt: new Date() },
    })
  }

  return true
}
