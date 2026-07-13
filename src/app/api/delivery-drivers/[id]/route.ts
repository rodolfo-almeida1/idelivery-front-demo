import { NextRequest, NextResponse } from 'next/server'
import { hash } from 'bcryptjs'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { driverAccessEmail } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export async function GET(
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

    const driver = await prisma.deliveryDriver.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!driver) {
      return NextResponse.json(
        { error: 'Entregador não encontrado' },
        { status: 404 }
      )
    }

    return NextResponse.json({ driver })
  } catch (error) {
    console.error('Error fetching delivery driver:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar entregador' },
      { status: 500 }
    )
  }
}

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
    const { name, phone, email, vehicleType, vehiclePlate, commissionRate, isActive, appPin } = body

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

    const normalizedPhone = normalizeDigits(phone || existingDriver.phone)
    if (normalizedPhone.length < 10) {
      return NextResponse.json(
        { error: 'Telefone inválido para acesso do entregador' },
        { status: 400 }
      )
    }

    if (appPin && String(appPin).trim().length < 4) {
      return NextResponse.json(
        { error: 'PIN deve ter ao menos 4 dígitos' },
        { status: 400 }
      )
    }

    const driver = await prisma.deliveryDriver.update({
      where: { id: params.id },
      data: {
        name,
        phone: normalizedPhone,
        email: email || null,
        vehicleType: vehicleType || null,
        vehiclePlate: vehiclePlate || null,
        commissionRate: commissionRate || null,
        isActive: isActive ?? true,
      },
    })

    const accessEmail = driverAccessEmail(tenantId, params.id)
    const existingAccessUser = await prisma.user.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email: accessEmail,
        },
      },
      select: { id: true },
    })

    if (appPin) {
      await prisma.user.upsert({
        where: {
          tenantId_email: {
            tenantId,
            email: accessEmail,
          },
        },
        create: {
          name: `${name} (Entregador)`,
          email: accessEmail,
          phone: normalizedPhone,
          password: await hash(String(appPin), 10),
          role: 'TENANT_STAFF',
          tenantId,
          isActive: isActive ?? true,
        },
        update: {
          name: `${name} (Entregador)`,
          phone: normalizedPhone,
          password: await hash(String(appPin), 10),
          isActive: isActive ?? true,
        },
      })
    } else if (existingAccessUser) {
      await prisma.user.update({
        where: {
          tenantId_email: {
            tenantId,
            email: accessEmail,
          },
        },
        data: {
          name: `${name} (Entregador)`,
          phone: normalizedPhone,
          isActive: isActive ?? true,
        },
      })
    }

    return NextResponse.json({ driver })
  } catch (error: any) {
    console.error('Error updating delivery driver:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar entregador' },
      { status: 500 }
    )
  }
}

export async function DELETE(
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

    const existingDriver = await prisma.deliveryDriver.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
      include: {
        _count: {
          select: {
            orders: true,
          },
        },
      },
    })

    if (!existingDriver) {
      return NextResponse.json(
        { error: 'Entregador não encontrado' },
        { status: 404 }
      )
    }

    // Verifica se há pedidos associados
    if (existingDriver._count.orders > 0) {
      // Ao invés de excluir, apenas desativa
      await prisma.deliveryDriver.update({
        where: { id: params.id },
        data: { isActive: false },
      })
      await prisma.user.updateMany({
        where: { email: driverAccessEmail(tenantId, params.id) },
        data: { isActive: false },
      })
    } else {
      // Se não há pedidos, pode excluir
      await prisma.deliveryDriver.delete({
        where: { id: params.id },
      })
      await prisma.user.deleteMany({
        where: { email: driverAccessEmail(tenantId, params.id) },
      })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Error deleting delivery driver:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao excluir entregador' },
      { status: 500 }
    )
  }
}


