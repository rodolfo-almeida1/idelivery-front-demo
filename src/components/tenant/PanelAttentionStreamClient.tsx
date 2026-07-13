'use client'

import { useRealtimeOrders } from '@/hooks/useRealtimeOrders'

/** Mantém um EventSource para `panel_attention` quando o layout não monta `OrderAlertSound` (ex.: Studio imersivo). */
export function PanelAttentionStreamClient() {
  useRealtimeOrders(undefined, undefined, undefined)
  return null
}
