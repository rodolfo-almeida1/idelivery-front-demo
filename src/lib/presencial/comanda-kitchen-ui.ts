import type { ComandaItemKitchenStatus } from '@/lib/presencial/types'
import { kitchenItemStatusLabel } from '@/lib/presencial/resolve-prep-destination'

const LABELS: Record<ComandaItemKitchenStatus, string> = {
  DRAFT: 'Rascunho',
  SENT: 'Enviado',
  PREPARING: 'Preparando',
  READY: 'Pronto',
  SERVED: 'Servido',
  CANCELLED: 'Cancelado',
}

const BADGE_CLASS: Record<ComandaItemKitchenStatus, string> = {
  DRAFT: 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200',
  SENT: 'bg-orange-200 text-orange-900 dark:bg-orange-900/50 dark:text-orange-100',
  PREPARING: 'bg-amber-200 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100',
  READY: 'bg-emerald-200 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-100',
  SERVED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  CANCELLED: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200',
}

export function kitchenStatusLabel(
  status: string | undefined,
  opts?: {
    prepStationSlug?: string | null
    prepStationName?: string | null
    prepDestination?: string | null
  }
): string {
  if (!status) return LABELS.DRAFT
  if (status === 'SENT' || status === 'PREPARING') {
    return kitchenItemStatusLabel(status, opts)
  }
  return LABELS[status as ComandaItemKitchenStatus] ?? status
}

export function kitchenStatusBadgeClass(status: string | undefined): string {
  if (!status) return BADGE_CLASS.DRAFT
  return BADGE_CLASS[status as ComandaItemKitchenStatus] ?? BADGE_CLASS.DRAFT
}

export type KitchenRoundGroup<T extends { id: string; kitchenStatus?: string; sentToKitchenAt?: string | null }> = {
  key: string
  title: string
  items: T[]
}

export function groupComandaItemsByKitchenRound<
  T extends { id: string; kitchenStatus?: string; sentToKitchenAt?: string | null; createdAt?: string }
>(items: T[]): KitchenRoundGroup<T>[] {
  const drafts = items.filter((i) => (i.kitchenStatus ?? 'DRAFT') === 'DRAFT')
  const sent = items.filter((i) => i.kitchenStatus && i.kitchenStatus !== 'DRAFT')

  const groups: KitchenRoundGroup<T>[] = []
  if (drafts.length) {
    groups.push({ key: 'draft', title: 'Ainda não enviados', items: drafts })
  }

  const byBatch = new Map<string, T[]>()
  for (const item of sent) {
    const batchKey = item.sentToKitchenAt ?? item.createdAt ?? 'unknown'
    const list = byBatch.get(batchKey) ?? []
    list.push(item)
    byBatch.set(batchKey, list)
  }

  const batches = [...byBatch.entries()].sort(([a], [b]) => a.localeCompare(b))
  batches.forEach(([key, batchItems], idx) => {
    const d = batchItems[0]?.sentToKitchenAt
    const title = d
      ? `Rodada ${idx + 1} · ${new Date(d).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
      : `Rodada ${idx + 1}`
    groups.push({ key, title, items: batchItems })
  })

  return groups
}
