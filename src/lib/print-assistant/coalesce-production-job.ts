import type { AssistantPrintJob } from '@/lib/print-assistant/print-rules'
import type { EnqueueOrderJobInput } from '@/lib/print-assistant/job-types'

export function receiveTargetCoversMerchant(target: string | null | undefined): boolean {
  return target === 'merchant' || target === 'both'
}

/**
 * Evita cupom de caixa duplicado: se o pedido já imprimiu ao receber (new_order),
 * a produção não reimprime o mesmo cupom de caixa.
 */
export function coalesceProductionOrderJob(
  job: AssistantPrintJob,
  receiveTargetByOrderId: Map<string, string>
): AssistantPrintJob | null {
  if (job.reason !== 'production') return job

  const receiveTarget = receiveTargetByOrderId.get(job.orderId)
  if (!receiveTarget || !receiveTargetCoversMerchant(receiveTarget)) return job

  if (job.target === 'merchant') return null
  if (job.target === 'both') return { ...job, target: 'kitchen' }
  return job
}

export function buildReceiveTargetMap(jobs: AssistantPrintJob[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const j of jobs) {
    if (j.reason !== 'new_order') continue
    if (!receiveTargetCoversMerchant(j.target)) continue
    map.set(j.orderId, j.target)
  }
  return map
}

export function coalesceProductionEnqueueInput(
  input: EnqueueOrderJobInput,
  receiveTarget: string | null | undefined
): EnqueueOrderJobInput | null {
  if (input.reason !== 'production') return input
  if (!receiveTarget || !receiveTargetCoversMerchant(receiveTarget)) return input

  if (input.target === 'merchant') return null
  if (input.target === 'both') return { ...input, target: 'kitchen' }
  return input
}
