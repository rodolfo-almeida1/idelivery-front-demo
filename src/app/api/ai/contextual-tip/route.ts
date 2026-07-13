import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { generateContextualTip } from '@/lib/ai/openai'
import { prisma } from '@/lib/prisma/client'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { page, context } = await request.json()

    if (!page) {
      return NextResponse.json(
        { error: 'Página é obrigatória' },
        { status: 400 }
      )
    }

    // Enriquece o contexto com dados reais
    const enrichedContext = { ...context }
    
    if (tenantId) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          businessType: true,
          _count: {
            select: {
              products: true,
              orders: true,
            },
          },
        },
      })

      if (tenant) {
        enrichedContext.businessType = tenant.businessType || context?.businessType
        enrichedContext.hasProducts = (tenant._count.products || 0) > 0
        enrichedContext.hasOrders = (tenant._count.orders || 0) > 0
      }
    }

    const tip = await generateContextualTip(page, enrichedContext, {
      tenantId,
      feature: 'contextual_tip_route',
    })

    if (!tip) {
      return NextResponse.json(
        { error: 'Não foi possível gerar a dica' },
        { status: 500 }
      )
    }

    return NextResponse.json({ tip })
  } catch (error: any) {
    console.error('Erro ao gerar dica contextual:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao gerar dica' },
      { status: 500 }
    )
  }
}

