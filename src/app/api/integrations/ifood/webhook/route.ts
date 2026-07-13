import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { burstPollIfoodEventsForIntegration } from '@/lib/ifood/ifood-events-polling'
import { parseOfficialIfoodWebhookEvent, isIfoodOfficialWebhookKeepalive } from '@/lib/ifood/parse-official-webhook-event'
import { parseIfoodInboundWebhookPayload } from '@/lib/ifood/parse-inbound-payload'
import { processIfoodOfficialEvent } from '@/lib/ifood/process-ifood-official-event'
import { processIfoodWebhookRequest } from '@/lib/ifood/process-webhook'
import {
  extractIfoodWebhookSecretFromRequest,
  verifyIfoodWebhookSecret,
} from '@/lib/ifood/verify-webhook-secret'
import { ifoodWebhookSigningSecret } from '@/lib/ifood/ifood-env'
import { verifyIfoodWebhookSignature } from '@/lib/ifood/webhook-signature-ifood'

export const dynamic = 'force-dynamic'

/**
 * Webhook iFood:
 * - Oficial: header `X-IFood-Signature` (HMAC com segredo do app que cadastrou o webhook —
 *   `IFOOD_WEBHOOK_CLIENT_SECRET` ou, se omitido, `IFOOD_CLIENT_SECRET`) + evento → GET pedido na API.
 * - Legado: JSON completo + segredo por loja (`X-iFood-Webhook-Secret` ou Bearer).
 */
export async function POST(request: Request) {
  const rawBody = await request.text()
  const webhookSigningSecret = ifoodWebhookSigningSecret()
  const sigHeader = request.headers.get('x-ifood-signature') ?? request.headers.get('X-IFood-Signature')

  if (sigHeader) {
    if (!webhookSigningSecret) {
      return NextResponse.json(
        {
          error:
            'IFOOD_WEBHOOK_CLIENT_SECRET (ou IFOOD_CLIENT_SECRET) não configurado no servidor',
        },
        { status: 503 }
      )
    }

    const sigOk = verifyIfoodWebhookSignature({
      clientSecret: webhookSigningSecret,
      rawBodyUtf8: rawBody,
      signatureHeader: sigHeader,
    })
    if (!sigOk) {
      return NextResponse.json({ error: 'Assinatura iFood inválida' }, { status: 401 })
    }

    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
    }

    if (isIfoodOfficialWebhookKeepalive(body)) {
      return NextResponse.json({ ok: true, presence: 'ack' }, { status: 202 })
    }

    const ev = parseOfficialIfoodWebhookEvent(body)
    if (!ev) {
      return NextResponse.json({ ok: true, ignored: true }, { status: 202 })
    }

    const integration = await prisma.tenantIfoodIntegration.findFirst({
      where: {
        merchantId: ev.merchantId,
        enabled: true,
        ifoodAccessToken: { not: null },
      },
      select: {
        id: true,
        tenantId: true,
        autoAcceptOrders: true,
      },
    })

    if (!integration) {
      return NextResponse.json(
        { error: 'Integração não encontrada, inativa ou sem vínculo OAuth concluído para este merchant' },
        { status: 404 }
      )
    }

    // Firefly Audit (POLLING): ACK só após GET :polling — burst imediato ao receber webhook.
    const pollResult = await burstPollIfoodEventsForIntegration(
      {
        id: integration.id,
        tenantId: integration.tenantId,
        merchantId: ev.merchantId,
        autoAcceptOrders: integration.autoAcceptOrders,
      },
      { attempts: 40, delayMs: 500 }
    )

    const handledInPoll =
      pollResult.eventsReceived > 0 && pollResult.processedEventIds.includes(ev.eventId)

    if (handledInPoll) {
      if (pollResult.errors.length) {
        console.warn('[ifood:webhook] poll+ack avisos', ev.eventId, pollResult.errors.join('; '))
      }
      return NextResponse.json(
        {
          ok: true,
          handledViaPolling: true,
          pollEventsAcked: pollResult.eventsAcked,
        },
        { status: 202 }
      )
    }

    console.warn(
      '[ifood:webhook] GET :polling vazio após burst — processando payload SEM ack direto (homologação POLLING). eventId=',
      ev.eventId
    )

    // Segunda chance em background: evento pode demorar a aparecer na fila do :polling.
    void burstPollIfoodEventsForIntegration(
      {
        id: integration.id,
        tenantId: integration.tenantId,
        merchantId: ev.merchantId,
        autoAcceptOrders: integration.autoAcceptOrders,
      },
      { attempts: 60, delayMs: 500 }
    ).catch((e) => console.warn('[ifood:webhook] burst pós-webhook falhou', ev.eventId, e))

    const result = await processIfoodOfficialEvent({
      integration: {
        id: integration.id,
        tenantId: integration.tenantId,
        autoAcceptOrders: integration.autoAcceptOrders,
      },
      event: ev,
      rawPayload: body,
    })

    if (!result.ok) {
      return NextResponse.json({ error: result.message ?? 'Falha ao processar evento' }, { status: 502 })
    }

    return NextResponse.json(
      {
        ok: true,
        duplicate: result.duplicate ?? false,
        orderId: result.orderId ?? null,
        pollEventsAcked: pollResult.eventsAcked,
        ackDeferredToPolling: true,
      },
      { status: 202 }
    )
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = parseIfoodInboundWebhookPayload(body)
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.message }, { status: 400 })
  }

  const integration = await prisma.tenantIfoodIntegration.findFirst({
    where: {
      merchantId: parsed.data.merchantId,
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

  const headerSecret = extractIfoodWebhookSecretFromRequest(request)
  if (!verifyIfoodWebhookSecret(headerSecret, integration.webhookSecret)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }

  const legacyEventCode =
    typeof body === 'object' && body !== null
      ? String(
          (body as Record<string, unknown>).fullCode ??
            (body as Record<string, unknown>).code ??
            ''
        ).trim()
      : ''

  const result = await processIfoodWebhookRequest({
    integration: {
      id: integration.id,
      tenantId: integration.tenantId,
      autoAcceptOrders: integration.autoAcceptOrders,
    },
    normalized: parsed.data,
    rawPayload: body,
    orderDetails: body,
    eventCode: legacyEventCode || undefined,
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
