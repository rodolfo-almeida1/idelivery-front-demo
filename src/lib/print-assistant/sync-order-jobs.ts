import { prisma } from '@/lib/prisma/client'
import { dedupeAssistantPrintJobs } from '@/lib/print-assistant/dedupe-print-jobs'
import { enqueuePrintAssistantJob } from '@/lib/print-assistant/enqueue-job'
import { resolvePrintJobsForOrder } from '@/lib/print-assistant/print-rules'
import type { TenantPrintPrefsInput } from '@/lib/tenant-print-policy'

export async function syncOrderPrintJobsForTenant(
  tenantId: string,
  since: Date,
  prefs: TenantPrintPrefsInput
): Promise<number> {
  const newOrders = await prisma.order.findMany({
    where: { tenantId, createdAt: { gt: since } },
    select: { id: true, orderNumber: true, status: true, createdAt: true, updatedAt: true },
    orderBy: { createdAt: 'asc' },
    take: 40,
  })

  const preparingHistory = await prisma.orderStatusHistory.findMany({
    where: {
      status: 'PREPARING',
      createdAt: { gt: since },
      order: { tenantId },
    },
    select: { orderId: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
    take: 40,
  })

  const preparingOrderIds = [...new Set(preparingHistory.map((h) => h.orderId))]
  const preparingOrders =
    preparingOrderIds.length > 0
      ? await prisma.order.findMany({
          where: { id: { in: preparingOrderIds } },
          select: { id: true, orderNumber: true, status: true, createdAt: true, updatedAt: true },
        })
      : []

  const jobs: ReturnType<typeof resolvePrintJobsForOrder> = []

  for (const o of newOrders) {
    jobs.push(...resolvePrintJobsForOrder(o, prefs, { isNew: true }))
  }

  for (const o of preparingOrders) {
    const hist = preparingHistory.find((h) => h.orderId === o.id)
    if (!hist) continue
    if (o.createdAt > since) continue
    jobs.push(...resolvePrintJobsForOrder(o, prefs, { statusChangedToPreparing: true }))
  }

  const deduped = dedupeAssistantPrintJobs(jobs)
  let enqueued = 0

  for (const job of deduped) {
    const { created } = await enqueuePrintAssistantJob(tenantId, {
      jobType: 'order',
      orderId: job.orderId,
      orderNumber: job.orderNumber,
      target: job.target,
      reason: job.reason,
    })
    if (created) enqueued += 1
  }

  return enqueued
}
