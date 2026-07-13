import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

// Por enquanto, retornar array vazio
    // Em produção, buscar campanhas do banco de dados
    const campaigns: any[] = []

    return NextResponse.json({ campaigns })
  } catch (error) {
    console.error('Error fetching campaigns:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar campanhas' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json()
    const { name, description, couponId, startDate, endDate } = body

    // Por enquanto, apenas retornar sucesso
    // Em produção, salvar no banco de dados
    return NextResponse.json({
      success: true,
      campaign: {
        id: Date.now().toString(),
        name,
        description,
        couponId,
        startDate,
        endDate,
        status: 'active',
        clicks: 0,
        conversions: 0,
        revenue: 0,
      },
    })
  } catch (error) {
    console.error('Error creating campaign:', error)
    return NextResponse.json(
      { error: 'Erro ao criar campanha' },
      { status: 500 }
    )
  }
}


