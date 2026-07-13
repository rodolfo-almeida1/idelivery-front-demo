export type WhatsAppBackendKind = 'evolution'

/** iDelivery usa exclusivamente Evolution API (WHATSAPP_EVOLUTION_URL + WHATSAPP_EVOLUTION_API_KEY). */
export function getWhatsAppBackendKind(): WhatsAppBackendKind {
  return 'evolution'
}

export function isEvolutionWhatsAppBackend(): boolean {
  return true
}
