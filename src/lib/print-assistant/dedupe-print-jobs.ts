import type { AssistantPrintJob } from '@/lib/print-assistant/print-rules'
import {
  buildReceiveTargetMap,
  coalesceProductionOrderJob,
} from '@/lib/print-assistant/coalesce-production-job'

/**
 * Evita cupom duplicado no caixa quando o pedido já imprimiu ao chegar e
 * a produção pediria o mesmo cupom de caixa de novo (mesmo lote de sync).
 */
export function dedupeAssistantPrintJobs(jobs: AssistantPrintJob[]): AssistantPrintJob[] {
  const receiveTargetByOrderId = buildReceiveTargetMap(jobs)
  const seen = new Set<string>()
  const out: AssistantPrintJob[] = []

  for (const j of jobs) {
    const job = coalesceProductionOrderJob(j, receiveTargetByOrderId)
    if (!job) continue

    const key = `${job.orderId}:${job.target}:${job.reason}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(job)
  }

  return out
}
