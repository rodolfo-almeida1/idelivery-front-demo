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

    // Busca o tenant e programa de fidelidade
    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      include: {
        loyaltyProgram: {
          include: {
            points: {
              orderBy: {
                createdAt: 'desc',
              },
              take: 20,
            },
          },
        },
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    // Identifica o cliente
    const cookieStore = await cookies()
    const customerId = cookieStore.get('customer_id')?.value

    if (!customerId || !tenant.loyaltyProgram) {
      return NextResponse.json({
        program: tenant.loyaltyProgram,
        totalPoints: 0,
        history: [],
      })
    }

    // Calcula pontos totais do cliente
    const allPoints = await prisma.loyaltyPoints.findMany({
      where: {
        userId: customerId,
        programId: tenant.loyaltyProgram.id,
      },
    })

    const totalPoints = allPoints.reduce((sum, p) => sum + p.points, 0)

    return NextResponse.json({
      program: tenant.loyaltyProgram,
      totalPoints,
      history: allPoints.slice(0, 20),
    })
  } catch (error) {
    console.error('Erro ao buscar pontos de fidelidade:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar pontos de fidelidade' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { tenantSlug, orderId, points } = body

    if (!tenantSlug || !orderId || !points) {
      return NextResponse.json(
        { error: 'Dados incompletos' },
        { status: 400 }
      )
    }

    // Busca o tenant e programa de fidelidade
    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      include: {
        loyaltyProgram: true,
      },
    })

    if (!tenant || !tenant.loyaltyProgram) {
      return NextResponse.json(
        { error: 'Programa de fidelidade não encontrado' },
        { status: 404 }
      )
    }

    // Identifica o cliente
    const cookieStore = await cookies()
    const customerId = cookieStore.get('customer_id')?.value

    if (!customerId) {
      return NextResponse.json(
        { error: 'Cliente não identificado' },
        { status: 401 }
      )
    }

    // Cria registro de pontos
    const loyaltyPoint = await prisma.loyaltyPoints.create({
      data: {
        points,
        type: 'EARNED',
        description: `Pontos ganhos no pedido #${orderId}`,
        userId: customerId,
        orderId,
        programId: tenant.loyaltyProgram.id,
      },
    })

    return NextResponse.json({ loyaltyPoint })
  } catch (error) {
    console.error('Erro ao adicionar pontos:', error)
    return NextResponse.json(
      { error: 'Erro ao adicionar pontos' },
      { status: 500 }
    )
  }
}


