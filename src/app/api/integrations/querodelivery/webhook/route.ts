import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { parseQueroDeliveryInboundWebhookPayload } from '@/lib/quero-delivery/parse-inbound-payload'
import { processQueroDeliveryWebhookRequest } from '@/lib/quero-delivery/process-webhook'
import {
  extractQueroDeliveryWebhookSecretFromRequest,
  verifyQueroDeliveryWebhookSecret,
} from '@/lib/quero-delivery/verify-webhook-secret'

export const dynamic = 'force-dynamic'

/**
 * Webhook Quero Delivery: configure `placeId`, `webhookSecret`, `enabled=true`.
 * O JSON deve seguir o modelo da API (api.quero.io), ex. `{ "r": true, "data": { ...pedido } }`,
 * ou um envelope com `placeId` + `order` montado pelo seu middleware (n8n, etc.).
 *
 * Headers: `X-Quero-Webhook-Secret`, `X-QueroDelivery-Webhook-Secret` ou `Authorization: Bearer <secret>`.
 */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = parseQueroDeliveryInboundWebhookPayload(body)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.message }, { status: 400 })
  }

  const integration = await prisma.tenantQueroDeliveryIntegration.findFirst({
    where: {
      placeId: parsed.data.placeId,
      enabled: true,
    },
    select: {
      id: true,
      tenantId: true,
      autoAcceptOrders: true,
      webhookSecret: true,
    },
  })

  if (!integration) {
    return NextResponse.json({ error: 'Integração não encontrada ou inativa' }, { status: 404 })
  }

  const headerSecret = extractQueroDeliveryWebhookSecretFromRequest(request)
  if (!verifyQueroDeliveryWebhookSecret(headerSecret, integration.webhookSecret)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const result = await processQueroDeliveryWebhookRequest({
    integration: {
      id: integration.id,
      tenantId: integration.tenantId,
      autoAcceptOrders: integration.autoAcceptOrders,
    },
    normalized: parsed.data,
    rawPayload: body,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status })
  }

  return NextResponse.json(
    {
      ok: true,
      duplicate: result.duplicate ?? false,
      orderId: result.orderId ?? null,
    },
    { status: result.status }
  )
}
