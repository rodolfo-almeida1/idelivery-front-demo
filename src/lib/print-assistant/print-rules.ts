import {
  resolveOrderPrintTargetForEvent,
  shouldAutoPrintOnManualOrderCreateResolved,
} from '@/lib/print/order-print-target'
import type { TenantPrintPrefsInput } from '@/lib/tenant-print-policy'

export type AssistantPrintJob = {
  orderId: string
  orderNumber: string
  target: 'merchant' | 'kitchen' | 'both'
  reason: 'new_order' | 'production'
}

type OrderSnapshot = {
  id: string
  orderNumber: string
  status: string
  createdAt: Date
  updatedAt: Date
}

export function resolvePrintJobsForOrder(
  order: OrderSnapshot,
  prefs: TenantPrintPrefsInput,
  opts?: { isNew?: boolean; statusChangedToPreparing?: boolean }
): AssistantPrintJob[] {
  const jobs: AssistantPrintJob[] = []
  const status = String(order.status).toUpperCase()

  const receiveTarget =
    opts?.isNew && (status === 'PENDING' || status === 'CONFIRMED')
      ? resolveOrderPrintTargetForEvent(prefs, 'on_receive')
      : null

  if (receiveTarget) {
    jobs.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      target: receiveTarget,
      reason: 'new_order',
    })
  }

  const productionTarget = opts?.statusChangedToPreparing
    ? resolveOrderPrintTargetForEvent(prefs, 'on_production')
    : null

  if (productionTarget) {
    jobs.push({
      orderId: order.id,
      orderNumber: order.orderNumber,
      target: productionTarget,
      reason: 'production',
    })
  } else if (
    opts?.isNew &&
    status === 'PREPARING' &&
    shouldAutoPrintOnManualOrderCreateResolved(prefs)
  ) {
    const t = resolveOrderPrintTargetForEvent(prefs, 'on_production')
    if (t) {
      jobs.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        target: t,
        reason: 'production',
      })
    }
  }

  return jobs
}
