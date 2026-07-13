/**
 * Pacing humanizado em envios WhatsApp (menos “bot”, menos risco de restrição).
 * Intervalos inteiros entre 3 e 5 segundos, aleatórios por envio.
 */
export const OUTBOUND_MESSAGE_GAP_MS_CHOICES = [3000, 4000, 5000] as const

export function pickOutboundMessageGapMs(): number {
  const i = Math.floor(Math.random() * OUTBOUND_MESSAGE_GAP_MS_CHOICES.length)
  return OUTBOUND_MESSAGE_GAP_MS_CHOICES[i]!
}

/** Delay antes do primeiro envio quando o caller não fixa `delay` (mesma faixa 3–5s). */
export function pickOutboundPreSendDelayMs(): number {
  return pickOutboundMessageGapMs()
}
