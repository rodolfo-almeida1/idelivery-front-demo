import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json()
    const { url, source, medium, campaign, term, content } = body

    // Por enquanto, apenas retornar sucesso
    // Em produção, salvar no banco de dados e rastrear cliques
    return NextResponse.json({
      success: true,
      link: {
        id: Date.now().toString(),
        url,
        source,
        medium,
        campaign,
        term,
        content,
        clicks: 0,
        conversions: 0,
      },
    })
  } catch (error) {
    console.error('Error saving UTM link:', error)
    return NextResponse.json(
      { error: 'Erro ao salvar link' },
      { status: 500 }
    )
  }
}


