import { NextRequest, NextResponse } from 'next/server'
import { hash } from 'bcryptjs'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { driverAccessEmail } from '@/lib/driver-app/auth'
import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const drivers = await prisma.deliveryDriver.findMany({
      where: {
        tenantId,
      },
      include: {
        _count: {
          select: {
            orders: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    // Calcular estatísticas para cada entregador
    const driversWithStats = await Promise.all(
      drivers.map(async (driver) => {
        const deliveredOrders = await prisma.order.findMany({
          where: {
            deliveryDriverId: driver.id,
            status: 'DELIVERED',
          },
          select: {
            total: true,
          },
        })

        const totalDeliveries = deliveredOrders.length
        const totalEarnings = deliveredOrders.reduce((sum, order) => {
          const commission = driver.commissionRate
            ? (order.total * driver.commissionRate) / 100
            : 0
          return sum + commission
        }, 0)

        const accessUser = await prisma.user.findUnique({
          where: {
            tenantId_email: {
              tenantId,
              email: driverAccessEmail(tenantId, driver.id),
            },
          },
          select: { id: true, isActive: true },
        })

        return {
          id: driver.id,
          name: driver.name,
          phone: driver.phone,
          email: driver.email,
          vehicleType: driver.vehicleType,
          vehiclePlate: driver.vehiclePlate,
          status: driver.status,
          commissionRate: driver.commissionRate,
          totalDeliveries,
          totalEarnings,
          isActive: driver.isActive,
          hasAppAccess: Boolean(accessUser?.id && accessUser.isActive),
        }
      })
    )

    return NextResponse.json({ drivers: driversWithStats })
  } catch (error) {
    console.error('Error fetching delivery drivers:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar entregadores' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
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

    if (!name || !phone) {
      return NextResponse.json(
        { error: 'Nome e telefone são obrigatórios' },
        { status: 400 }
      )
    }

    const normalizedPhone = normalizeDigits(phone)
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

    const driver = await prisma.deliveryDriver.create({
      data: {
        tenantId,
        name,
        phone: normalizedPhone,
        email: email || null,
        vehicleType: vehicleType || null,
        vehiclePlate: vehiclePlate || null,
        commissionRate: commissionRate || null,
        status: 'offline',
        isActive: isActive ?? true,
      },
    })

    if (appPin) {
      await prisma.user.upsert({
        where: {
          tenantId_email: {
            tenantId,
            email: driverAccessEmail(tenantId, driver.id),
          },
        },
        create: {
          name: `${name} (Entregador)`,
          email: driverAccessEmail(tenantId, driver.id),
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
    }

    return NextResponse.json({ driver }, { status: 201 })
  } catch (error: any) {
    console.error('Error creating delivery driver:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao criar entregador' },
      { status: 500 }
    )
  }
}


