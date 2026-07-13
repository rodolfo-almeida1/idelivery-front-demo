import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { analyzeSentimentWithAI } from '@/lib/ai/sentiment-analysis'
import { prisma } from '@/lib/prisma/client'
import { formatDate } from '@/lib/utils/format'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    // Busca reviews
    const reviews = await prisma.review.findMany({
      where: {
        order: {
          tenantId,
        },
      },
      include: {
        order: {
          include: {
            items: {
              take: 1,
              include: {
                product: {
                  select: { name: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100, // Limita para análise
    })

    if (reviews.length === 0) {
      return NextResponse.json({
        error: 'Nenhum review encontrado',
        analysis: {
          overallSentiment: 'neutral',
          satisfactionScore: 0,
          summary: 'Ainda não há reviews suficientes para análise.',
          topComplaints: [],
          topPraises: [],
          recommendations: [],
          trends: { improving: [], declining: [] },
        },
      })
    }

    // Prepara dados
    const averageRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length

    const reviewData = {
      reviews: reviews.map(r => ({
        rating: r.rating,
        comment: r.comment || undefined,
        productName: r.order.items[0]?.product?.name,
        date: formatDate(r.createdAt),
      })),
      totalReviews: reviews.length,
      averageRating,
    }

    // Analisa com IA
    const analysis = await analyzeSentimentWithAI(reviewData)

    return NextResponse.json({ analysis, data: reviewData })
  } catch (error: any) {
    console.error('Erro ao analisar sentimento:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao analisar sentimento' },
      { status: 500 }
    )
  }
}

