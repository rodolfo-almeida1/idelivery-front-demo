import { NextRequest, NextResponse } from 'next/server'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { searchParams } = request.nextUrl
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10)))

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { tenantId: auth.tenantId },
        select: {
          id: true,
          rating: true,
          comment: true,
          reply: true,
          repliedAt: true,
          createdAt: true,
          user: { select: { name: true } },
          order: { select: { orderNumber: true, customerName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.review.count({ where: { tenantId: auth.tenantId } }),
    ])

    const avgResult = await prisma.review.aggregate({
      where: { tenantId: auth.tenantId },
      _avg: { rating: true },
    })

    return NextResponse.json({
      reviews,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      averageRating: Number((avgResult._avg.rating ?? 0).toFixed(1)),
    })
  } catch (e) {
    console.error('[GET /api/tenant-app/reviews]', e)
    return NextResponse.json({ error: 'Erro ao carregar avaliações' }, { status: 500 })
  }
}
