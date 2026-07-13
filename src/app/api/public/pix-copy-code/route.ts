import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { parsePixCopiaFromNotes } from '@/lib/payments/pix-internal-notes'

/**
 * Retorna o código PIX copia-e-cola do pedido (link curto para WhatsApp).
 * O pedido precisa existir e ainda não estar pago.
 */
export async function GET(request: NextRequest) {
  const orderId = request.nextUrl.searchParams.get('orderId')?.trim()
  if (!orderId) {
    return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 })
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { internalNotes: true, paymentStatus: true },
  })

  if (!order || order.paymentStatus === 'paid') {
    return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  }

  const code = parsePixCopiaFromNotes(order.internalNotes)
  if (!code) {
    return NextResponse.json({ error: 'Código PIX indisponível' }, { status: 404 })
  }

  return NextResponse.json({ code })
}
