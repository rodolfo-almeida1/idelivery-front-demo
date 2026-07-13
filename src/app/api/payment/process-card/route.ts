import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  buildMercadoPagoAdditionalInfoItemsFromOrder,
  createMercadoPagoPaymentFromBrickForm,
  resolveMercadoPagoCredentials,
} from '@/lib/payments/mercado-pago'
import { markOrderPaidAndMoveToPreparing, runAfterOnlinePaymentConfirmed } from '@/lib/payments/order-paid-flow'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orderId = String((body as { orderId?: unknown }).orderId || '').trim()
    const formData = ((body as { formData?: Record<string, unknown> }).formData || {}) as Record<string, unknown>
    const deviceId = String((body as { deviceId?: unknown }).deviceId || '').trim() || null

    if (!orderId) {
      return NextResponse.json({ error: 'Pedido não informado.' }, { status: 400 })
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        tenant: { select: { id: true, name: true } },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                description: true,
                image: true,
              },
            },
          },
        },
      },
    })
    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
    }
    if (order.cardCheckoutMode !== 'online') {
      return NextResponse.json({ error: 'Este pedido não está marcado para cartão online.' }, { status: 400 })
    }

    const credentials = await resolveMercadoPagoCredentials(order.tenantId)
    if (!credentials.ok) {
      return NextResponse.json({ error: credentials.error }, { status: 400 })
    }

    const additionalInfoItems = buildMercadoPagoAdditionalInfoItemsFromOrder({
      id: order.id,
      orderNumber: order.orderNumber,
      total: order.total,
      deliveryFee: order.deliveryFee,
      items: order.items,
    })

    const payment = await createMercadoPagoPaymentFromBrickForm({
      accessToken: credentials.data.accessToken,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: order.total,
      customerName: order.customerName ?? null,
      customerEmail: order.customerEmail ?? null,
      tenantName: order.tenant.name,
      formData,
      deviceId,
      additionalInfoItems,
    })

    const status = String(payment?.status || '').toLowerCase()
    const notesLine = `[MP CARD] payment=${String(payment?.id || '').trim()} status=${status}`
    const nextInternalNotes = [order.internalNotes || '', notesLine].filter(Boolean).join('\n').slice(0, 4000)

    if (status === 'approved') {
      await prisma.order.update({
        where: { id: order.id },
        data: { internalNotes: nextInternalNotes },
      })
      await markOrderPaidAndMoveToPreparing(order.id)
      await runAfterOnlinePaymentConfirmed(order.id)
    } else if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(status)) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'failed', internalNotes: nextInternalNotes },
      })
    } else {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'pending', internalNotes: nextInternalNotes },
      })
    }

    return NextResponse.json({
      ok: true,
      status,
      paymentId: payment?.id ? String(payment.id) : null,
    })
  } catch (error) {
    console.error('[payment/process-card] erro:', error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Erro ao processar cartão',
      },
      { status: 500 }
    )
  }
}
