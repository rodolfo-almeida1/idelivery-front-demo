import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

// Por enquanto, retornar dados mockados
    // Em produção, calcular a partir de dados reais
    const roi = {
      totalInvestment: 0,
      totalRevenue: 0,
      roi: 0,
      cpa: 0,
      ltv: 0,
    }

    return NextResponse.json(roi)
  } catch (error) {
    console.error('Error fetching ROI:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar ROI' },
      { status: 500 }
    )
  }
}


