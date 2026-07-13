import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { optimizePriceWithAI } from '@/lib/ai/price-optimization'
import { prisma } from '@/lib/prisma/client'

function subDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setDate(result.getDate() - days)
  return result
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { productId } = await request.json()

    if (!productId) {
      return NextResponse.json({ error: 'ID do produto é obrigatório' }, { status: 400 })
    }

    // Busca produto primeiro
    const product = await prisma.product.findUnique({
      where: { id: productId, tenantId },
      select: {
        id: true,
        name: true,
        price: true,
        categoryId: true,
      },
    })

    if (!product) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    // Busca dados relacionados
    const [orders, similarProducts] = await Promise.all([
      prisma.orderItem.findMany({
        where: {
          productId,
          order: {
            tenantId,
            status: { not: 'CANCELLED' },
            createdAt: { gte: subDays(new Date(), 30) },
          },
        },
        select: {
          quantity: true,
          totalPrice: true,
        },
      }),
      prisma.product.findMany({
        where: {
          tenantId,
          categoryId: product.categoryId,
          isActive: true,
          id: { not: productId },
        },
        take: 5,
        select: {
          name: true,
          price: true,
        },
      }),
    ])

    // Calcula métricas
    const quantitySold = orders.reduce((sum, o) => sum + o.quantity, 0)
    const revenue = orders.reduce((sum, o) => sum + o.totalPrice, 0)

    // Busca reviews se disponível
    const reviews = await prisma.review.findMany({
      where: {
        order: {
          tenantId,
          items: {
            some: { productId },
          },
        },
      },
      select: {
        rating: true,
      },
      take: 50,
    })

    const averageRating = reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : undefined

    // Prepara dados para IA
    const priceData = {
      productId: product.id,
      name: product.name,
      currentPrice: product.price,
      quantitySold,
      revenue,
      averageRating,
      totalReviews: reviews.length,
      similarProducts: similarProducts.map(p => ({ name: p.name, price: p.price })),
    }

    // Otimiza com IA
    const optimization = await optimizePriceWithAI(priceData)

    return NextResponse.json({ optimization, data: priceData })
  } catch (error: any) {
    console.error('Erro ao otimizar preço:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao otimizar preço' },
      { status: 500 }
    )
  }
}

