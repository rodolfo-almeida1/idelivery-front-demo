import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { resolveOrderItemDisplayName } from '@/lib/orders/order-item-display-name'

import { orderPaymentSummaryLine } from '@/lib/constants/payment-method'

export async function GET(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const order = await prisma.order.findFirst({
      where: {
        id: params.orderId,
        tenantId,
      },
      include: {
        tenant: {
          select: {
            name: true,
            phone: true,
            email: true,
          },
        },
        user: {
          select: {
            name: true,
            phone: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                name: true,
              },
            },
            variants: {
              select: {
                name: true,
                price: true,
              },
            },
            extras: {
              select: {
                name: true,
                price: true,
              },
            },
          },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    return NextResponse.json({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      type: order.type,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      cardCheckoutMode: order.cardCheckoutMode,
      paymentSummaryLine: orderPaymentSummaryLine({
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        cardCheckoutMode: order.cardCheckoutMode,
      }),
      notes: order.notes,
      createdAt: order.createdAt.toISOString(),
      customer: {
        name: order.user?.name || order.customerName || 'Cliente',
        phone: order.user?.phone || order.customerPhone || null,
      },
      delivery: {
        address: order.deliveryAddress,
        city: order.deliveryCity,
        state: order.deliveryState,
        zipCode: order.deliveryZipCode,
      },
      totals: {
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        discount: order.discount,
        total: order.total,
      },
      tenant: {
        name: order.tenant.name,
        phone: order.tenant.phone,
        email: order.tenant.email,
      },
      items: order.items.map((item) => ({
        id: item.id,
        name: resolveOrderItemDisplayName(item.product.name, item.notes),
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        notes: item.notes,
        variants: item.variants,
        extras: item.extras,
      })),
    })
  } catch (error) {
    console.error('GET /api/orders/[orderId]/print error', error)
    return NextResponse.json({ error: 'Erro ao buscar pedido' }, { status: 500 })
  }
}
