import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { enqueueWhatsappOrderStatusNotification } from '@/lib/outbound/enqueue-outbound-whatsapp'
import { notifyDriverNewOutForDelivery } from '@/lib/driver-app/notify-driver-push'

export async function PUT(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { driverId } = body

    // Verifica se o pedido existe e pertence ao tenant
    const order = await prisma.order.findFirst({
      where: {
        id: params.orderId,
        tenantId,
      },
    })

    if (!order) {
      return NextResponse.json(
        { error: 'Pedido não encontrado' },
        { status: 404 }
      )
    }

    // Se um driverId foi fornecido, verifica se ele existe e pertence ao tenant
    if (driverId) {
      const driver = await prisma.deliveryDriver.findFirst({
        where: {
          id: driverId,
          tenantId,
          isActive: true,
        },
      })

      if (!driver) {
        return NextResponse.json(
          { error: 'Entregador não encontrado ou inativo' },
          { status: 404 }
        )
      }

      // Atualiza o status do entregador para "delivering" se estiver disponível
      if (driver.status === 'available') {
        await prisma.deliveryDriver.update({
          where: { id: driverId },
          data: { status: 'delivering' },
        })
      }

      // Atualiza o pedido com o entregador e muda o status para OUT_FOR_DELIVERY se ainda não estiver
      const updatedOrder = await prisma.order.update({
        where: { id: params.orderId },
        data: {
          deliveryDriverId: driverId,
          status: order.status === 'READY' || order.status === 'PREPARING' 
            ? OrderStatus.OUT_FOR_DELIVERY 
            : order.status,
        },
        include: {
          deliveryDriver: true,
        },
      })

      // Cria histórico de status se mudou para OUT_FOR_DELIVERY
      if (updatedOrder.status === OrderStatus.OUT_FOR_DELIVERY && order.status !== OrderStatus.OUT_FOR_DELIVERY) {
        await prisma.orderStatusHistory.create({
          data: {
            orderId: params.orderId,
            status: OrderStatus.OUT_FOR_DELIVERY,
            changedBy: session.user.id || 'system',
            notes: `Entregador ${driver.name} atribuído`,
          },
        })
        try {
          await enqueueWhatsappOrderStatusNotification({
            tenantId,
            orderId: params.orderId,
            status: OrderStatus.OUT_FOR_DELIVERY,
          })
        } catch (e) {
          console.error('Erro ao enfileirar WhatsApp (saiu para entrega):', e)
        }

        try {
          await notifyDriverNewOutForDelivery(driverId, {
            orderNumber: updatedOrder.orderNumber,
            address: updatedOrder.deliveryAddress || 'Endereço não informado',
          })
        } catch (e) {
          console.error('Erro ao enviar push ao entregador:', e)
        }
      }

      return NextResponse.json({ order: updatedOrder })
    } else {
      // Remove o entregador do pedido
      const previousDriverId = order.deliveryDriverId

      const updatedOrder = await prisma.order.update({
        where: { id: params.orderId },
        data: {
          deliveryDriverId: null,
        },
      })

      // Se havia um entregador atribuído, verifica se ele tem outros pedidos em entrega
      if (previousDriverId) {
        const otherDeliveries = await prisma.order.count({
          where: {
            deliveryDriverId: previousDriverId,
            status: OrderStatus.OUT_FOR_DELIVERY,
          },
        })

        // Se não há mais entregas, volta o status do entregador para "available"
        if (otherDeliveries === 0) {
          await prisma.deliveryDriver.update({
            where: { id: previousDriverId },
            data: { status: 'available' },
          })
        }
      }

      return NextResponse.json({ order: updatedOrder })
    }
  } catch (error: any) {
    console.error('Error assigning driver to order:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atribuir entregador' },
      { status: 500 }
    )
  }
}

