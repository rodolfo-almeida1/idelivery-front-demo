import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { Prisma } from '@prisma/client'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const normalizePhone = (value: string | null | undefined) => String(value || '').replace(/\D/g, '')
    const idParam = decodeURIComponent(params.id)
    const phoneFromParam = idParam.startsWith('phone:') ? normalizePhone(idParam.slice(6)) : ''

    const tenantCustomer = await prisma.tenantCustomer.findFirst({
      where: phoneFromParam
        ? { tenantId, phone: phoneFromParam }
        : { id: params.id, tenantId },
      select: { id: true, name: true, email: true, phone: true },
    })

    const legacyUser = tenantCustomer
      ? null
      : await prisma.user.findUnique({
          where: { id: params.id, role: 'CLIENT' },
          select: { id: true, name: true, email: true, phone: true },
        })

    if (!tenantCustomer && !legacyUser) {
      return NextResponse.json({ error: 'Cliente não encontrado' }, { status: 404 })
    }

    const customerPhoneNormalized = tenantCustomer
      ? normalizePhone(tenantCustomer.phone)
      : phoneFromParam || normalizePhone(legacyUser?.phone)

    const orderFilters: Prisma.OrderWhereInput[] = []
    if (legacyUser) orderFilters.push({ userId: legacyUser.id })
    if (customerPhoneNormalized) orderFilters.push({ customerPhone: { contains: customerPhoneNormalized.slice(-8) } })
    if (orderFilters.length === 0) {
      return NextResponse.json({ error: 'Cliente sem identificador válido' }, { status: 400 })
    }

    const rawOrders = await prisma.order.findMany({
      where: {
        tenantId,
        status: { not: 'CANCELLED' },
        OR: orderFilters,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        items: {
          include: { product: { select: { name: true } } },
        },
      },
    })

    const orders = rawOrders.filter((order) => {
      if (legacyUser && order.userId === legacyUser.id) return true
      if (customerPhoneNormalized && normalizePhone(order.customerPhone) === customerPhoneNormalized) return true
      return false
    })

    const totalSpent = orders.reduce((acc, order) => acc + order.total, 0)
    const displayName = tenantCustomer?.name || legacyUser?.name || orders[0]?.customerName || 'Cliente'
    const displayEmail = tenantCustomer?.email || legacyUser?.email || orders[0]?.customerEmail || ''

    const loyaltyPoints = legacyUser
      ? await prisma.loyaltyPoints.aggregate({
          where: {
            userId: legacyUser.id,
            program: { tenantId },
          },
          _sum: { points: true },
        })
      : { _sum: { points: 0 } }

    return NextResponse.json({
      client: {
        id: params.id,
        name: displayName,
        email: displayEmail,
        phone: customerPhoneNormalized || null,
        orderCount: orders.length,
        totalSpent,
        loyaltyPoints: loyaltyPoints._sum.points ?? 0,
      },
      orders: orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentMethod: order.paymentMethod,
        total: order.total,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((item) => ({
          quantity: item.quantity,
          product: { name: item.product?.name || 'Produto' },
        })),
      })),
    })
  } catch (error) {
    console.error('Error fetching client history:', error)
    return NextResponse.json({ error: 'Erro ao carregar histórico do cliente' }, { status: 500 })
  }
}
