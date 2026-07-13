import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'
import {
  formatThermalPreview,
  formatThermalPrint,
  sendToThermalPrinter,
  type OrderPrintData,
} from '@/lib/printers/thermal-printer'

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const order = await prisma.order.findFirst({
      where: { id: params.orderId, tenantId: auth.tenantId },
      include: {
        items: {
          include: {
            product: { select: { name: true } },
            variants: { select: { name: true, price: true } },
            extras: { select: { name: true, price: true } },
          },
        },
        user: { select: { name: true, phone: true } },
      },
    })
    if (!order) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })

    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { name: true, thermalPrinterEnabled: true, thermalPrinterIP: true },
    })

    const printData: OrderPrintData = {
      orderNumber: order.orderNumber,
      customerName: order.user?.name ?? order.customerName ?? 'Cliente',
      customerPhone: order.customerPhone ?? order.user?.phone ?? null,
      customerAddress: order.deliveryAddress ?? undefined,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        name: item.product?.name ?? '?',
        quantity: item.quantity,
        price: item.totalPrice / item.quantity,
        notes: item.notes,
        variants: item.variants.map((v) => ({ name: v.name, price: v.price })),
        extras: item.extras.map((e) => ({ name: e.name, price: e.price })),
      })),
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee || undefined,
      discount: order.discount || undefined,
      total: order.total,
      paymentMethod: order.paymentMethod ?? undefined,
      paymentStatus: order.paymentStatus,
      cardCheckoutMode: order.cardCheckoutMode,
      notes: order.notes ?? undefined,
      tenantName: tenant?.name ?? 'Loja',
    }

    const opts = { printerIP: tenant?.thermalPrinterIP ?? '0.0.0.0', printerPort: 9100, paperWidth: 80 as const }
    const printContent = formatThermalPreview(printData, opts)

    if (!tenant?.thermalPrinterEnabled || !tenant.thermalPrinterIP) {
      return NextResponse.json({ success: false, manualOnly: true, printContent })
    }

    const result = await sendToThermalPrinter(formatThermalPrint(printData, opts), opts)
    if (result.success) {
      return NextResponse.json({ success: true })
    }
    return NextResponse.json({ success: false, error: result.error, printContent })
  } catch (e) {
    console.error('[POST /api/tenant-app/orders/[orderId]/print]', e)
    return NextResponse.json({ error: 'Erro ao imprimir' }, { status: 500 })
  }
}
