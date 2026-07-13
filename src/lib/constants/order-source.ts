import type { OrderSource } from '@prisma/client'

export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  CHECKOUT: 'Site / cardápio',
  WHATSAPP: 'WhatsApp',
  PRESENCIAL: 'PDV / presencial',
  IFOOD: 'iFood',
  QUERO_DELIVERY: 'Quero Delivery',
  MANUAL: 'Manual / painel',
}

export function orderSourceLabel(source: OrderSource | string | null | undefined): string {
  if (!source) return ORDER_SOURCE_LABELS.CHECKOUT
  return ORDER_SOURCE_LABELS[source as OrderSource] ?? String(source)
}
