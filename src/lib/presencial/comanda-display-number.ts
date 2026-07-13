import type { Prisma } from '@prisma/client'

const BUSINESS_TZ = 'America/Sao_Paulo'

/** Início/fim do “dia operacional” (meia-noite em SP) em UTC para filtros no banco. */
export function getComandaBusinessDayUtcRange(now = new Date()): { start: Date; end: Date } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const y = Number(parts.find((p) => p.type === 'year')?.value)
  const m = Number(parts.find((p) => p.type === 'month')?.value)
  const d = Number(parts.find((p) => p.type === 'day')?.value)
  // 03:00 UTC ≈ 00:00 BRT (sem DST); suficiente para sequência diária
  const start = new Date(Date.UTC(y, m - 1, d, 3, 0, 0, 0))
  const end = new Date(Date.UTC(y, m - 1, d + 1, 3, 0, 0, 0))
  return { start, end }
}

export async function allocateNextComandaDisplayNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  now = new Date()
): Promise<number> {
  const { start, end } = getComandaBusinessDayUtcRange(now)
  const agg = await tx.comanda.aggregate({
    where: {
      tenantId,
      createdAt: { gte: start, lt: end },
      displayNumber: { not: null },
    },
    _max: { displayNumber: true },
  })
  return (agg._max.displayNumber ?? 0) + 1
}

export async function ensureComandaDisplayNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  comandaId: string
): Promise<number | null> {
  const row = await tx.comanda.findFirst({
    where: { id: comandaId, tenantId },
    select: { displayNumber: true },
  })
  if (!row) return null
  if (row.displayNumber != null) return row.displayNumber
  const next = await allocateNextComandaDisplayNumber(tx, tenantId)
  await tx.comanda.update({
    where: { id: comandaId },
    data: { displayNumber: next },
  })
  return next
}

/** Rótulo curto: "Comanda #12" ou "Comanda #12 · Mesa 3" */
export function formatComandaDisplayRef(input: {
  displayNumber?: number | null
  mesa?: { name?: string | null } | null
  label?: string | null
  fallbackId?: string
}): string {
  const num =
    input.displayNumber != null
      ? `#${input.displayNumber}`
      : input.fallbackId
        ? input.fallbackId.slice(-6).toUpperCase()
        : ''
  const base = num ? `Comanda ${num}` : 'Comanda'
  const mesa = input.mesa?.name?.trim()
  if (mesa) return `${base} · ${mesa}`
  const label = input.label?.trim()
  if (label) return `${base} · ${label}`
  return base
}
