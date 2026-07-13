import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import {
  buildMercadoPagoAdditionalInfoItemsFromOrder,
  createMercadoPagoPixPayment,
  resolveMercadoPagoCredentials,
} from '@/lib/payments/mercado-pago'
import {
  appendMercadoPagoPixCopiaToNotes,
  markPixWhatsAppSent,
  notesIncludePixWhatsAppSent,
} from '@/lib/payments/pix-internal-notes'
import { notifyMercadoPagoPixCopyCode } from '@/lib/notifications/whatsapp'

/**
 * Cria intenção de pagamento para PIX e prepara cartão online.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { orderId, paymentMethod, cardCheckoutMode } = body as {
      orderId?: string
      paymentMethod?: string
      cardCheckoutMode?: string
    }

    if (!orderId || !paymentMethod) {
      return NextResponse.json(
        { error: 'Dados incompletos' },
        { status: 400 }
      )
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        tenant: { select: { id: true, slug: true, name: true, whatsappEnabled: true } },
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
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }
    const amountToCharge =
      order.partialPaymentEnabled && order.upfrontPaidAmount > 0 ? order.upfrontPaidAmount : order.total

    const credentials = await resolveMercadoPagoCredentials(order.tenantId)
    if (!credentials.ok) {
      return NextResponse.json({ error: credentials.error }, { status: 400 })
    }

    if ((paymentMethod === 'CREDIT_CARD' || paymentMethod === 'DEBIT_CARD') && cardCheckoutMode === 'online') {
      if (!credentials.data.publicKey) {
        return NextResponse.json(
          { error: 'Public key do gateway não configurada para cartão online.' },
          { status: 400 }
        )
      }
      await prisma.order.update({
        where: { id: orderId },
        data: {
          paymentMethod,
          cardCheckoutMode: 'online',
          paymentStatus: 'pending',
        },
      })
      return NextResponse.json({
        paymentIntent: {
          type: 'CARD',
          publicKey: credentials.data.publicKey,
        },
      })
    }

    if (paymentMethod !== 'PIX') {
      return NextResponse.json(
        { error: 'Método não suporta intenção automática neste endpoint.' },
        { status: 400 }
      )
    }

    const additionalInfoItems = buildMercadoPagoAdditionalInfoItemsFromOrder({
      id: order.id,
      orderNumber: order.orderNumber,
      total: amountToCharge,
      deliveryFee: order.deliveryFee,
      items: order.items,
    })

    const pixPayment = await createMercadoPagoPixPayment({
      accessToken: credentials.data.accessToken,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: amountToCharge,
      customerName: order.customerName ?? null,
      customerEmail: order.customerEmail ?? null,
      tenantName: order.tenant.name,
      additionalInfoItems,
    })

    const tx = pixPayment?.point_of_interaction?.transaction_data || {}
    const qrCode = typeof tx?.qr_code === 'string' ? tx.qr_code : null
    const qrCodeBase64 = typeof tx?.qr_code_base64 === 'string' ? tx.qr_code_base64 : null
    const ticketUrl = typeof tx?.ticket_url === 'string' ? tx.ticket_url : null

    const withB64 = qrCode
      ? appendMercadoPagoPixCopiaToNotes(order.internalNotes, qrCode)
      : (order.internalNotes || '')
    let mergedNotes = [
      withB64,
      `[MP PIX] payment=${String(pixPayment?.id || '').trim()} ticket=${String(ticketUrl || '').trim()}`,
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 4000)

    const shouldSendPixMsg =
      Boolean(qrCode) &&
      Boolean(order.customerPhone?.trim()) &&
      order.tenant.whatsappEnabled &&
      !notesIncludePixWhatsAppSent(order.internalNotes)

    if (shouldSendPixMsg) {
      try {
        await notifyMercadoPagoPixCopyCode(order.tenantId, {
          customerPhone: order.customerPhone!,
          pixCode: qrCode!,
        })
        mergedNotes = markPixWhatsAppSent(mergedNotes)
      } catch (e) {
        console.warn('[create-intent] WhatsApp PIX copia:', e)
      }
    }

    await prisma.order.update({
      where: { id: orderId },
      data: {
        paymentMethod,
        paymentStatus: 'pending',
        internalNotes: mergedNotes,
      },
    })

    return NextResponse.json({
      paymentIntent: {
        type: 'PIX',
        id: String(pixPayment?.id || ''),
        status: String(pixPayment?.status || 'pending'),
        qrCode,
        qrCodeBase64,
        ticketUrl,
      },
    })
  } catch (error) {
    console.error('Erro ao criar intenção de pagamento:', error)
    return NextResponse.json(
      { error: 'Erro ao processar pagamento' },
      { status: 500 }
    )
  }
}
