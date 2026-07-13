const PREFIX = 'mesaqr:'

/** Texto em `itemsText` quando o cliente pede a conta pelo QR. */
export const MESA_QR_BILL_REQUEST_TEXT = 'Pediu a conta pelo QR'

export type MesaQrAttentionPayload = {
  mesaId: string
  mesaName: string
  comandaId: string
  itemsText: string
}

export function buildMesaQrAttentionSummary(input: MesaQrAttentionPayload): string {
  const safe = (s: string) => s.replace(/\|/g, '/').slice(0, 120)
  return `${PREFIX}${safe(input.mesaId)}|${safe(input.mesaName)}|${safe(input.comandaId)}|${safe(input.itemsText)}`
}

export function parseMesaQrAttentionSummary(
  summary: string | null | undefined
): MesaQrAttentionPayload | null {
  if (!summary?.startsWith(PREFIX)) return null
  const parts = summary.slice(PREFIX.length).split('|')
  if (parts.length < 4) return null
  const [mesaId, mesaName, comandaId, ...rest] = parts
  if (!mesaId || !mesaName || !comandaId) return null
  return {
    mesaId,
    mesaName,
    comandaId,
    itemsText: rest.join('|'),
  }
}

export function humanMesaQrAttentionMessage(payload: MesaQrAttentionPayload): string {
  if (isMesaQrBillRequestText(payload.itemsText)) {
    return `${payload.mesaName} pediu a conta pelo QR`
  }
  return `Cliente pediu na ${payload.mesaName}: ${payload.itemsText}`
}

export function isMesaQrBillRequestText(itemsText: string): boolean {
  return itemsText.trim() === MESA_QR_BILL_REQUEST_TEXT
}
