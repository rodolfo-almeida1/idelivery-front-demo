import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'

async function validateCouponHandler(
  code: string,
  orderValue: number,
  tenantIdOrSlug: string,
  userId?: string,
  deliveryFee?: number
) {
  const tenant = await prisma.tenant.findFirst({
    where: { OR: [{ id: tenantIdOrSlug }, { slug: tenantIdOrSlug }] },
    select: { id: true },
  })
  if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

  const coupon = await prisma.coupon.findFirst({
    where: { code: code.toUpperCase(), tenantId: tenant.id, status: 'ACTIVE' },
  })
  if (!coupon) return NextResponse.json({ error: 'Cupom inválido' }, { status: 404 })

  const now = new Date()
  if (coupon.validFrom > now) return NextResponse.json({ error: 'Cupom ainda não válido' }, { status: 400 })
  if (coupon.validUntil && coupon.validUntil < now) return NextResponse.json({ error: 'Cupom expirado' }, { status: 400 })
  if (coupon.minOrderValue && orderValue < coupon.minOrderValue) {
    return NextResponse.json({ error: `Valor mínimo: R$ ${coupon.minOrderValue.toFixed(2)}` }, { status: 400 })
  }
  if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
    return NextResponse.json({ error: 'Cupom esgotado' }, { status: 400 })
  }
  if (userId && coupon.userUsageLimit) {
    const count = await prisma.couponUsage.count({
      where: { couponId: coupon.id, userId },
    })
    if (count >= coupon.userUsageLimit) {
      return NextResponse.json({ error: 'Você já usou este cupom' }, { status: 400 })
    }
  }

  if (coupon.firstPurchaseOnly && userId) {
    const priorOrders = await prisma.order.count({
      where: { tenantId: tenant.id, userId, status: { not: 'CANCELLED' } },
    })
    if (priorOrders > 0) {
      return NextResponse.json(
        { error: 'Cupom válido apenas na primeira compra' },
        { status: 400 }
      )
    }
  }

  let discount = 0
  if (coupon.type === 'PERCENTAGE') {
    discount = (orderValue * coupon.value) / 100
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount)
  } else if (coupon.type === 'FREE_SHIPPING') {
    const fee = deliveryFee ?? 0
    if (fee <= 0) {
      return NextResponse.json(
        { error: 'Informe o frete para aplicar este cupom' },
        { status: 400 }
      )
    }
    discount = fee
  } else if (coupon.type === 'GIFT') {
    return NextResponse.json({ error: 'Cupom de brinde indisponível' }, { status: 400 })
  } else {
    discount = coupon.value
  }
  discount = Math.min(discount, orderValue + (deliveryFee ?? 0))
  return NextResponse.json({ valid: true, discount, coupon: { id: coupon.id } })
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get('code')
    const orderTotal = parseFloat(searchParams.get('orderTotal') || '0')
    const deliveryFee = parseFloat(searchParams.get('deliveryFee') || '0')
    const tenantId = searchParams.get('tenantId') || searchParams.get('tenantSlug')
    const userId = searchParams.get('userId') || undefined

    if (!code || !tenantId || isNaN(orderTotal)) {
      return NextResponse.json({ valid: false, error: 'Dados incompletos' }, { status: 400 })
    }
    return validateCouponHandler(code, orderTotal, tenantId, userId, deliveryFee)
  } catch (error) {
    console.error('Erro ao validar cupom:', error)
    return NextResponse.json({ error: 'Erro ao validar cupom' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { code, tenantSlug, tenantId, orderValue, orderTotal, userId, deliveryFee } = body
    const orderVal = orderValue ?? orderTotal ?? 0
    const tenantRef = tenantId || tenantSlug
    const fee = typeof deliveryFee === 'number' ? deliveryFee : parseFloat(deliveryFee || '0')
    if (!code || !tenantRef || !orderVal) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    return validateCouponHandler(code, orderVal, tenantRef, userId, fee)
  } catch (error) {
    console.error('Erro ao validar cupom:', error)
    return NextResponse.json(
      { error: 'Erro ao validar cupom' },
      { status: 500 }
    )
  }
}


