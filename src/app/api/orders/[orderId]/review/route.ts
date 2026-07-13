import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { cookies } from 'next/headers'

export async function POST(
  request: NextRequest,
  { params }: { params: { orderId: string } }
) {
  try {
    const { orderId } = params
    const body = await request.json()
    const { rating, comment } = body

    if (!rating || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: 'Avaliação deve ser entre 1 e 5 estrelas' },
        { status: 400 }
      )
    }

    // Busca o pedido
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        tenant: {
          select: { id: true },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
    }

    // Verifica se já existe avaliação
    const existingReview = await prisma.review.findUnique({
      where: { orderId },
    })

    if (existingReview) {
      return NextResponse.json(
        { error: 'Este pedido já foi avaliado' },
        { status: 400 }
      )
    }

    // Identifica o cliente
    const cookieStore = await cookies()
    const customerId = cookieStore.get('customer_id')?.value

    // Cria a avaliação
    const review = await prisma.review.create({
      data: {
        rating,
        comment: comment || null,
        orderId,
        userId: customerId || null,
        tenantId: order.tenantId,
      },
    })

    return NextResponse.json({ review })
  } catch (error) {
    console.error('Erro ao criar avaliação:', error)
    return NextResponse.json(
      { error: 'Erro ao criar avaliação' },
      { status: 500 }
    )
  }
}


