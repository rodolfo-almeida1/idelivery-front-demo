const ORDER_BASE = (orderId: string) =>
  `https://merchant-api.ifood.com.br/order/v1.0/orders/${encodeURIComponent(orderId)}`

export type IfoodCancellationReason = {
  code: string
  description: string
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  return null
}

function parseReasonRow(row: unknown): IfoodCancellationReason | null {
  const r = asRecord(row)
  if (!r) return null
  const code = String(r.code ?? r.cancellationCode ?? r.cancelCodeId ?? '').trim()
  const description = String(r.description ?? r.reason ?? r.name ?? code).trim()
  if (!code) return null
  return { code, description: description || code }
}

/** Motivos válidos mudam por pedido e etapa — sempre consultar por orderId. */
export async function fetchIfoodCancellationReasons(
  orderId: string,
  accessToken: string
): Promise<{ ok: true; reasons: IfoodCancellationReason[] } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch(`${ORDER_BASE(orderId)}/cancellationReasons`, {
      headers: { Authorization: `Bearer ${accessToken}`, accept: 'application/json' },
      cache: 'no-store',
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return {
        ok: false,
        status: res.status,
        error: text.slice(0, 300) || res.statusText,
      }
    }
    const json = (await res.json()) as unknown
    const root = asRecord(json)
    const reasonsRaw = (root?.reasons ?? json) as unknown
    if (!Array.isArray(reasonsRaw)) {
      return { ok: false, status: 0, error: 'Resposta inválida de cancellationReasons' }
    }
    const reasons = reasonsRaw
      .map(parseReasonRow)
      .filter((r): r is IfoodCancellationReason => Boolean(r))
    return { ok: true, reasons }
  } catch (e) {
    return {
      ok: false,
      status: 0,
      error: e instanceof Error ? e.message : 'Erro ao buscar motivos',
    }
  }
}

export function pickDefaultIfoodCancellationReason(
  reasons: IfoodCancellationReason[]
): IfoodCancellationReason | null {
  if (reasons.length === 0) return null
  const preferred = ['503', '502', '501', '504', '505']
  for (const code of preferred) {
    const hit = reasons.find((r) => r.code === code)
    if (hit) return hit
  }
  return reasons[0] ?? null
}
