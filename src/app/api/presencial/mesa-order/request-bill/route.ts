import { NextRequest, NextResponse } from 'next/server'
import { NotificationChannel, NotificationType } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { isRateLimited } from '@/lib/http/simple-rate-limit'
import { buildMesaQrAttentionSummary } from '@/lib/presencial/mesa-qr-attention'
import { resolveMesaOrderPublicContext } from '@/lib/presencial/mesa-order-public'
import { recordTenantPanelAttentionSignal } from '@/lib/tenant/panel-attention-signal'

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 8

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const slug = typeof body.slug === 'string' ? body.slug.trim() : ''
    const mesaId = typeof body.mesaId === 'string' ? body.mesaId.trim() : ''

    if (!slug || !mesaId) {
      return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 })
    }

    const rateKey = `${slug}:${mesaId}:${clientIp(request)}`
    if (isRateLimited('mesa-request-bill', rateKey, MAX_PER_WINDOW, WINDOW_MS)) {
      return NextResponse.json(
        { error: 'Aguarde um momento antes de solicitar novamente.' },
        { status: 429 }
      )
    }

    const ctx = await resolveMesaOrderPublicContext(slug, mesaId)
    if (!ctx) {
      return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
    }

    const now = new Date()

    const result = await prisma.$transaction(async (tx) => {
      const comanda = await tx.comanda.findFirst({
        where: {
          tenantId: ctx.tenant.id,
          mesaId: ctx.mesa.id,
          status: 'OPEN',
        },
        select: { id: true, billRequestedAt: true, items: { select: { id: true } } },
      })
      if (!comanda) throw new Error('NO_COMANDA')
      if (comanda.items.length === 0) throw new Error('EMPTY_COMANDA')

      await tx.comanda.update({
        where: { id: comanda.id },
        data: { billRequestedAt: comanda.billRequestedAt ?? now },
      })

      await tx.mesa.updateMany({
        where: { id: ctx.mesa.id, tenantId: ctx.tenant.id },
        data: { status: 'BILL_REQUESTED' },
      })

      return { comandaId: comanda.id, alreadyRequested: Boolean(comanda.billRequestedAt) }
    })

    if (!result.alreadyRequested) {
      await prisma.notification
        .create({
          data: {
            type: NotificationType.SYSTEM,
            channel: NotificationChannel.IN_APP,
            title: `💳 ${ctx.mesa.name} — Cliente pediu a conta`,
            message: `A mesa ${ctx.mesa.name} solicitou fechamento pelo QR. Prepare o consumo para impressão.`,
            tenantId: ctx.tenant.id,
            data: {
              kind: 'mesa_bill_request',
              mesaId: ctx.mesa.id,
              comandaId: result.comandaId,
            },
          },
        })
        .catch(() => null)

      void recordTenantPanelAttentionSignal({
        tenantId: ctx.tenant.id,
        kind: 'mesa_self_order',
        orderId: result.comandaId,
        summary: buildMesaQrAttentionSummary({
          mesaId: ctx.mesa.id,
          mesaName: ctx.mesa.name,
          comandaId: result.comandaId,
          itemsText: 'Pediu a conta pelo QR',
        }),
      })
    }

    return NextResponse.json({
      success: true,
      billRequestedAt: now.toISOString(),
      alreadyRequested: result.alreadyRequested,
    })
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'NO_COMANDA') {
        return NextResponse.json(
          { error: 'Nenhuma comanda aberta nesta mesa. Faça um pedido primeiro.' },
          { status: 400 }
        )
      }
      if (error.message === 'EMPTY_COMANDA') {
        return NextResponse.json({ error: 'Comanda sem consumo' }, { status: 400 })
      }
    }
    console.error('[mesa-order/request-bill]', error)
    return NextResponse.json({ error: 'Erro ao pedir conta' }, { status: 500 })
  }
}
