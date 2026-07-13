import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { generateMenuSuggestions } from '@/lib/ai/openai'

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { businessType, existingProducts, customPrompt } = await request.json()

    if (!businessType) {
      return NextResponse.json({ error: 'Tipo de negócio é obrigatório' }, { status: 400 })
    }

    const suggestions = await generateMenuSuggestions(
      businessType,
      existingProducts,
      { tenantId, feature: 'generate_menu_route' }
    )

    return NextResponse.json(suggestions)
  } catch (error: any) {
    console.error('Erro ao gerar cardápio:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao gerar cardápio' },
      { status: 500 }
    )
  }
}

