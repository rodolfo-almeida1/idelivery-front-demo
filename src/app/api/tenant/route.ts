import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        businessType: true,
        slug: true,
      },
    })

    if (!tenant) {
      return NextResponse.json({ error: 'Tenant não encontrado' }, { status: 404 })
    }

    return NextResponse.json(tenant)
  } catch (error: any) {
    console.error('Erro ao buscar tenant:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao buscar tenant' },
      { status: 500 }
    )
  }
}

