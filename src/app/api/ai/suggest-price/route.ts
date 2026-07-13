import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { suggestProductPrice } from '@/lib/ai/openai'
import { prisma } from '@/lib/prisma/client'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { productName, businessType } = await request.json()

    if (!productName || !businessType) {
      return NextResponse.json(
        { error: 'Nome do produto e tipo de negócio são obrigatórios' },
        { status: 400 }
      )
    }

    // Busca produtos similares do mesmo tenant
    const similarProducts = await prisma.product.findMany({
      where: {
        tenantId,
        isActive: true,
      },
      select: {
        name: true,
        price: true,
      },
      take: 5,
    })

    const price = await suggestProductPrice(
      productName,
      businessType,
      similarProducts.length > 0 ? similarProducts : undefined,
      { tenantId, feature: 'suggest_price_route' }
    )

    if (!price) {
      return NextResponse.json(
        { error: 'Não foi possível sugerir um preço' },
        { status: 500 }
      )
    }

    return NextResponse.json({ price })
  } catch (error: any) {
    console.error('Erro ao sugerir preço:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao sugerir preço' },
      { status: 500 }
    )
  }
}

