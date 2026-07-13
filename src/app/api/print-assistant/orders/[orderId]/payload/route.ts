import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import { buildEscposPayloads } from '@/lib/print-assistant/escpos-payload'
import type { PrintTarget } from '@/lib/print/dispatch-thermal-print'

function parseTarget(value: string | null): PrintTarget {
  const v = String(value ?? 'merchant').toLowerCase()
  if (v === 'both' || v === 'kitchen') return v
  return 'merchant'
}

export async function GET(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const target = parseTarget(request.nextUrl.searchParams.get('target'))

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId: auth.tenantId },
      include: {
        items: {
          include: {
            product: { include: { category: { select: { name: true } } } },
            variants: true,
            extras: true,
          },
        },
        user: { select: { name: true, phone: true } },
        tenant: { select: { name: true } },
      },
    })

    if (!order) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: {
        thermalPaperWidth: true,
        name: true,
        document: true,
        receiptShowCnpj: true,
        receiptShowCategory: true,
        receiptShowDescription: true,
        receiptPizzaDisplayMode: true,
        receiptAddonQuantityMode: true,
      },
    })

    const payloads = buildEscposPayloads(
      {
        ...order,
        tenant: { name: tenant?.name ?? order.tenant?.name ?? 'Loja' },
      },
      target,
      tenant?.thermalPaperWidth,
      tenant ?? undefined
    )

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      target,
      paperWidth: payloads.paperWidth,
      merchantEscposBase64: payloads.merchant ?? null,
      kitchenEscposBase64: payloads.kitchen ?? null,
    })
  } catch (e) {
    console.error('[GET /api/print-assistant/orders/[orderId]/payload]', e)
    return NextResponse.json({ error: 'Erro ao gerar cupom' }, { status: 500 })
  }
}
