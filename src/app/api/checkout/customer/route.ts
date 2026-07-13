import { NextRequest, NextResponse } from 'next/server'
import { resolveTenant } from '@/lib/tenant/middleware'
import { prisma } from '@/lib/prisma/client'

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '')
}

export async function GET(request: NextRequest) {
  try {
    const slug = request.nextUrl.searchParams.get('slug')
    const phone = request.nextUrl.searchParams.get('phone')

    if (!slug || !phone) {
      return NextResponse.json(
        { error: 'slug e phone são obrigatórios' },
        { status: 400 }
      )
    }

    const tenantId = await resolveTenant(slug, false)
    if (!tenantId) {
      return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })
    }

    const normalized = normalizePhone(phone)
    if (normalized.length < 10) {
      return NextResponse.json(
        { error: 'Telefone inválido' },
        { status: 400 }
      )
    }

    const customer = await prisma.tenantCustomer.findUnique({
      where: {
        tenantId_phone: { tenantId, phone: normalized },
      },
    })

    if (!customer) {
      return NextResponse.json(null, { status: 404 })
    }

    return NextResponse.json({
      name: customer.name ?? '',
      email: customer.email ?? '',
      deliveryAddress: customer.deliveryAddress ?? '',
      deliveryNeighborhood: customer.deliveryNeighborhood ?? '',
      deliveryCity: customer.deliveryCity ?? '',
      deliveryState: customer.deliveryState ?? '',
      deliveryZipCode: customer.deliveryZipCode ?? '',
    })
  } catch (error) {
    console.error('[checkout/customer] Erro ao buscar cliente:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar dados do cliente' },
      { status: 500 }
    )
  }
}
