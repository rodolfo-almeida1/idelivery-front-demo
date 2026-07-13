import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { generateProductDescription } from '@/lib/ai/openai'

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

    const description = await generateProductDescription(productName, businessType, {
      tenantId,
      feature: 'generate_description_route',
    })

    if (!description) {
      return NextResponse.json(
        { error: 'Não foi possível gerar a descrição' },
        { status: 500 }
      )
    }

    return NextResponse.json({ description })
  } catch (error: any) {
    console.error('Erro ao gerar descrição:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao gerar descrição' },
      { status: 500 }
    )
  }
}

