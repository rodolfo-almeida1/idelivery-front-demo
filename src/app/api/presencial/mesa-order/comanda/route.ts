import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { computeComandaTotals } from '@/lib/presencial/comanda-service-fee'
import { resolveMesaOrderPublicContext } from '@/lib/presencial/mesa-order-public'

/** Estado público da comanda aberta da mesa (QR do cliente). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const mesaId = searchParams.get('mesaId')?.trim()
  const slug = searchParams.get('slug')?.trim()

  if (!mesaId || !slug) {
    return NextResponse.json({ error: 'Parâmetros inválidos' }, { status: 400 })
  }

  const ctx = await resolveMesaOrderPublicContext(slug, mesaId)
  if (!ctx) {
    return NextResponse.json({ error: 'Mesa não encontrada' }, { status: 404 })
  }

  const comanda = await prisma.comanda.findFirst({
    where: { tenantId: ctx.tenant.id, mesaId: ctx.mesa.id, status: 'OPEN' },
    select: {
      id: true,
      displayNumber: true,
      subtotal: true,
      discount: true,
      total: true,
      serviceFeePct: true,
      serviceFeeAmt: true,
      billRequestedAt: true,
      items: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          productId: true,
          quantity: true,
          unitPrice: true,
          totalPrice: true,
          notes: true,
          kitchenStatus: true,
          createdAt: true,
          product: { select: { id: true, name: true, image: true } },
        },
      },
    },
  })

  const serialized = comanda
    ? (() => {
        const subtotal = comanda.items.reduce((s, i) => s + i.totalPrice, 0)
        const totals = computeComandaTotals({
          subtotal,
          discount: comanda.discount,
          serviceFeePct: comanda.serviceFeePct,
        })
        return {
          id: comanda.id,
          displayNumber: comanda.displayNumber,
          subtotal,
          discount: comanda.discount,
          serviceFeePct: comanda.serviceFeePct,
          serviceFeeAmt: totals.serviceFeeAmt,
          total: totals.total,
          billRequestedAt: comanda.billRequestedAt?.toISOString() ?? null,
          items: comanda.items.map((item) => ({
            ...item,
            createdAt: item.createdAt.toISOString(),
          })),
        }
      })()
    : null

  return NextResponse.json({
    mesa: ctx.mesa,
    comanda: serialized,
  })
}
