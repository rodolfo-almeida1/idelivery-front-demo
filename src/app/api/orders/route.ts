import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { OrderStatus } from '@prisma/client'
import { resolveTenantOrdersApiAuth } from '@/lib/tenant-app/orders-api-auth'

export async function GET(request: NextRequest) {
  try {
    const { ok, tenantId: effectiveTenantId } = await resolveTenantOrdersApiAuth(request)

    if (!ok || !effectiveTenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const tenantId = searchParams.get('tenantId')
    const statusesParam = searchParams.get('statuses')
    const full = searchParams.get('full') === '1'
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)))
    const search = searchParams.get('search')?.trim() || null
    const paymentMethodParam = searchParams.get('paymentMethod')?.trim() || null
    const startDateParam = searchParams.get('startDate')?.trim() || null
    const endDateParam = searchParams.get('endDate')?.trim() || null

    if (tenantId && effectiveTenantId !== tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 403 }
      )
    }

    const finalTenantId = tenantId || effectiveTenantId

    // Parse statuses
    let statuses: OrderStatus[] | undefined
    if (statusesParam) {
      statuses = statusesParam.split(',').map(s => s.trim() as OrderStatus)
    }

    type WhereClause = Record<string, unknown>
    const where: WhereClause = {
      tenantId: finalTenantId,
      ...(statuses && statuses.length > 0 ? { status: { in: statuses } } : {}),
      ...(paymentMethodParam ? { paymentMethod: paymentMethodParam } : {}),
      ...(startDateParam || endDateParam ? {
        createdAt: {
          ...(startDateParam ? { gte: new Date(startDateParam) } : {}),
          ...(endDateParam ? { lte: new Date(endDateParam + 'T23:59:59.999Z') } : {}),
        }
      } : {}),
      ...(search ? {
        OR: [
          { orderNumber: { contains: search, mode: 'insensitive' } },
          { customerName: { contains: search, mode: 'insensitive' } },
          { customerPhone: { contains: search } },
        ]
      } : {}),
    }

    if (full) {
      const [orders, total] = await Promise.all([
        prisma.order.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { name: true } },
            deliveryDriver: {
              select: { id: true, name: true, phone: true, status: true },
            },
            items: {
              select: {
                id: true,
                quantity: true,
                unitPrice: true,
                totalPrice: true,
                notes: true,
                product: { select: { name: true } },
                variants: { select: { name: true, price: true } },
                extras: { select: { name: true, price: true } },
              },
            },
          },
        }),
        prisma.order.count({ where }),
      ])
      const totalPages = Math.ceil(total / limit)
      return NextResponse.json({ orders, total, page, totalPages })
    }

    const orders = await prisma.order.findMany({
      where,
      select: {
        id: true,
        status: true,
        total: true,
        orderNumber: true,
        createdAt: true,
        commercialType: true,
        partyUnits: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json({ orders })
  } catch (error) {
    console.error('Error fetching orders:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar pedidos' },
      { status: 500 }
    )
  }
}
