import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { cookies } from 'next/headers'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const tenantSlug = searchParams.get('tenantSlug')

    if (!tenantSlug) {
      return NextResponse.json({ error: 'Slug do tenant é obrigatório' }, { status: 400 })
    }

    // Busca o tenant pelo slug
    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    // Tenta identificar o cliente pelo cookie ou telefone informado
    const cookieStore = await cookies()
    const customerId = cookieStore.get('customer_id')?.value
    const customerPhoneRaw = searchParams.get('customerPhone')?.trim() || ''
    const normalizedPhone = customerPhoneRaw.replace(/\D/g, '')

    // NUNCA retornar todos os pedidos do tenant sem identificação do cliente
    if (!customerId && normalizedPhone.length < 8) {
      return NextResponse.json({ orders: [], tenantId: tenant.id })
    }

    // Busca pedidos do cliente identificado
    const whereClause: any = {
      tenantId: tenant.id,
    }

    // Se tiver customerId, busca por userId.
    if (customerId) {
      whereClause.userId = customerId
    } else {
      const phoneSuffix = normalizedPhone.slice(-8)
      whereClause.OR = [
        { customerPhone: customerPhoneRaw },
        { customerPhone: normalizedPhone },
        ...(phoneSuffix ? [{ customerPhone: { endsWith: phoneSuffix } }] : []),
      ]
    }

    const orders = await prisma.order.findMany({
      where: whereClause,
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                image: true,
              },
            },
            variants: { select: { name: true, price: true } },
            extras: { select: { name: true, price: true } },
          },
        },
        user: {
          select: {
            name: true,
          },
        },
        statusHistory: {
          orderBy: {
            createdAt: 'asc',
          },
          select: {
            id: true,
            status: true,
            createdAt: true,
            notes: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 50, // Limita a 50 pedidos mais recentes
    })

    return NextResponse.json({ orders, tenantId: tenant.id })
  } catch (error) {
    console.error('Erro ao buscar pedidos do cliente:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar pedidos' },
      { status: 500 }
    )
  }
}

