import { prisma } from '@/lib/prisma/client'
import { normalizeDigits } from '@/lib/utils/brazil-phone'

export type ResolvedOrderCoupon = {
  couponId: string
  code: string
  discount: number
  freeShipping: boolean
}

export async function resolveOrderCouponDiscount(input: {
  tenantId: string
  code: string
  subtotal: number
  deliveryFee: number
  customerPhone?: string | null
}): Promise<{ ok: true; data: ResolvedOrderCoupon } | { ok: false; error: string }> {
  const code = input.code.trim().toUpperCase()
  if (!code) return { ok: false, error: 'Cupom inválido' }

  const coupon = await prisma.coupon.findFirst({
    where: { code, tenantId: input.tenantId, status: 'ACTIVE' },
  })
  if (!coupon) return { ok: false, error: 'Cupom inválido' }

  const now = new Date()
  if (coupon.validFrom > now) return { ok: false, error: 'Cupom ainda não válido' }
  if (coupon.validUntil && coupon.validUntil < now) return { ok: false, error: 'Cupom expirado' }
  if (coupon.minOrderValue != null && input.subtotal < coupon.minOrderValue) {
    return {
      ok: false,
      error: `Valor mínimo do pedido: R$ ${coupon.minOrderValue.toFixed(2).replace('.', ',')}`,
    }
  }
  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit) {
    return { ok: false, error: 'Cupom esgotado' }
  }

  const phone = normalizeDigits(input.customerPhone || '')
  if (coupon.userUsageLimit != null && phone.length >= 10) {
    const prior = await prisma.couponUsage.count({
      where: {
        couponId: coupon.id,
        order: { customerPhone: { contains: phone.slice(-11) } },
      },
    })
    if (prior >= coupon.userUsageLimit) {
      return { ok: false, error: 'Você já usou este cupom' }
    }
  }

  if (coupon.firstPurchaseOnly && phone.length >= 10) {
    const priorOrders = await prisma.order.count({
      where: {
        tenantId: input.tenantId,
        status: { not: 'CANCELLED' },
        customerPhone: { contains: phone.slice(-11) },
      },
    })
    if (priorOrders > 0) {
      return { ok: false, error: 'Cupom válido apenas na primeira compra' }
    }
  }

  const orderCap = input.subtotal + Math.max(0, input.deliveryFee)
  let discount = 0
  let freeShipping = false

  if (coupon.type === 'PERCENTAGE') {
    discount = (input.subtotal * coupon.value) / 100
    if (coupon.maxDiscount != null) discount = Math.min(discount, coupon.maxDiscount)
  } else if (coupon.type === 'FREE_SHIPPING') {
    const fee = Math.max(0, input.deliveryFee)
    if (fee <= 0) return { ok: false, error: 'Informe o frete para aplicar este cupom' }
    discount = fee
    freeShipping = true
  } else if (coupon.type === 'GIFT') {
    return { ok: false, error: 'Cupom de brinde indisponível no checkout' }
  } else {
    discount = coupon.value
  }

  discount = Math.min(Math.round(discount * 100) / 100, orderCap)

  return {
    ok: true,
    data: { couponId: coupon.id, code: coupon.code, discount, freeShipping },
  }
}
