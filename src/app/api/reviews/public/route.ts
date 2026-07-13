import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const tenantSlug = searchParams.get('tenantSlug')

    if (!tenantSlug) {
      return NextResponse.json({ error: 'Slug do tenant é obrigatório' }, { status: 400 })
    }

    // Busca o tenant
    const tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    // Busca avaliações públicas (apenas as aprovadas/visíveis)
    const reviews = await prisma.review.findMany({
      where: { tenantId: tenant.id },
      include: {
        user: {
          select: {
            name: true,
            avatar: true,
          },
        },
        order: {
          select: {
            orderNumber: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 20, // Últimas 20 avaliações
    })

    // Calcula média e estatísticas
    const averageRating =
      reviews.length > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
        : 0

    // Conta avaliações por estrela
    const ratingCounts = {
      5: reviews.filter(r => r.rating === 5).length,
      4: reviews.filter(r => r.rating === 4).length,
      3: reviews.filter(r => r.rating === 3).length,
      2: reviews.filter(r => r.rating === 2).length,
      1: reviews.filter(r => r.rating === 1).length,
    }

    return NextResponse.json({
      reviews,
      averageRating: Math.round(averageRating * 10) / 10,
      totalReviews: reviews.length,
      ratingCounts,
    })
  } catch (error) {
    console.error('Erro ao buscar avaliações públicas:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar avaliações' },
      { status: 500 }
    )
  }
}


