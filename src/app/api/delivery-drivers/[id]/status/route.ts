import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { status } = body

    if (!['available', 'delivering', 'offline'].includes(status)) {
      return NextResponse.json(
        { error: 'Status inválido' },
        { status: 400 }
      )
    }

    const existingDriver = await prisma.deliveryDriver.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!existingDriver) {
      return NextResponse.json(
        { error: 'Entregador não encontrado' },
        { status: 404 }
      )
    }

    const driver = await prisma.deliveryDriver.update({
      where: { id: params.id },
      data: { status },
    })

    return NextResponse.json({ driver })
  } catch (error: any) {
    console.error('Error updating driver status:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar status' },
      { status: 500 }
    )
  }
}


