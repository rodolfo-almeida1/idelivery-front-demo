import { acknowledgeIfoodEvents } from '@/lib/ifood/events-api'
import { getValidIfoodAccessTokenForIntegration } from '@/lib/ifood/ifood-access-token'
import { persistIfoodEventBeforeAck } from '@/lib/ifood/persist-ifood-event'

/** Persiste + confirma evento na Events API (Firefly Audit / homologação). */
export async function ackIfoodEventForIntegration(args: {
  integrationId: string
  eventId: string
  rawPayload?: unknown
  merchantId?: string
}): Promise<{ ok: boolean; status: number; error?: string }> {
  const eventId = args.eventId.trim()
  if (!eventId) return { ok: false, status: 0, error: 'eventId vazio' }

  if (args.rawPayload !== undefined) {
    await persistIfoodEventBeforeAck({
      integrationId: args.integrationId,
      eventId,
      rawPayload: args.rawPayload,
    })
  }

  const token = await getValidIfoodAccessTokenForIntegration(args.integrationId)
  if (!token) return { ok: false, status: 0, error: 'sem token OAuth' }

  return acknowledgeIfoodEvents(token, [eventId], {
    merchantId: args.merchantId,
  })
}
