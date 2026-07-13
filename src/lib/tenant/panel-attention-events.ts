/** Nome do evento para destacar pedidos no painel (extras WhatsApp). */
export const PANEL_ATTENTION_ORDERS_EVENT = 'idelivery:panel-attention-orders'

/** Sinal de atendimento humano / handoff WhatsApp (payload em `detail.signals`). */
export const PANEL_ATTENTION_WHATSAPP_HANDOFF_EVENT = 'idelivery:panel-attention-whatsapp-handoff'

/** Abre o inbox flutuante do WhatsApp já na conversa do `contactId` (detail.contactId). */
export const WHATSAPP_HANDOFF_OPEN_INBOX_EVENT = 'idelivery:whatsapp-handoff-open-inbox'

import type { MesaQrAttentionPayload } from '@/lib/presencial/mesa-qr-attention'

/** Novo pedido via QR na mesa. */
export const PANEL_ATTENTION_MESA_EVENT = 'idelivery:panel-attention-mesa'

export type PanelAttentionMesaEventDetail = {
  signals?: Array<{ id?: string; kind?: string; summary?: string | null }>
  mesaQr?: MesaQrAttentionPayload | null
}

/** Snapshot do salão mudou (SSE / panel_attention salão). */
export const SALAO_CHANGED_EVENT = 'idelivery:salao-changed'

/** Tocar alerta sonoro de pedido QR na mesa (detail: { dedupeKey?: string }). */
export const MESA_QR_PLAY_SOUND_EVENT = 'idelivery:mesa-qr-play-sound'

/** Pedido novo — motor centralizado toca uma vez por lote (detail: { orderIds, batchKey }). */
export const NEW_ORDER_PLAY_SOUND_EVENT = 'idelivery:new-order-play-sound'

export type NewOrderPlaySoundEventDetail = {
  orderIds: string[]
  batchKey: string
}
