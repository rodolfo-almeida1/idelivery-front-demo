import { NextRequest, NextResponse } from 'next/server'
import { CouponType } from '@prisma/client'
import { getTenantAppAuthFromRequest } from '@/lib/tenant-app/bearer-auth'
import { prisma } from '@/lib/prisma/client'

const couponSelect = {
  id: true,
  code: true,
  type: true,
  value: true,
  description: true,
  minOrderValue: true,
  maxDiscount: true,
  usageLimit: true,
  usageCount: true,
  userUsageLimit: true,
  validFrom: true,
  validUntil: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const

export async function GET(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const coupons = await prisma.coupon.findMany({
      where: { tenantId: auth.tenantId },
      select: couponSelect,
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ coupons })
  } catch (e) {
    console.error('[GET /api/tenant-app/coupons]', e)
    return NextResponse.json({ error: 'Erro ao carregar cupons' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const body = (await request.json().catch(() => ({}))) as {
      code?: string
      type?: string
      value?: number
      description?: string | null
      minOrderValue?: number | null
      maxDiscount?: number | null
      usageLimit?: number | null
      userUsageLimit?: number | null
      validFrom?: string | null
      validUntil?: string | null
    }

    const code = body.code?.trim().toUpperCase()
    if (!code) return NextResponse.json({ error: 'Código obrigatório' }, { status: 400 })
    const type = body.type === 'FIXED' ? CouponType.FIXED : CouponType.PERCENTAGE
    if (body.value == null || body.value < 0) return NextResponse.json({ error: 'Valor inválido' }, { status: 400 })
    if (type === CouponType.PERCENTAGE && body.value > 100) {
      return NextResponse.json({ error: 'Percentual máximo 100' }, { status: 400 })
    }

    const existing = await prisma.coupon.findFirst({ where: { tenantId: auth.tenantId, code } })
    if (existing) return NextResponse.json({ error: 'Código já existe' }, { status: 409 })

    const validFrom = body.validFrom ? new Date(body.validFrom) : new Date()
    const validUntil = body.validUntil ? new Date(body.validUntil) : null

    const coupon = await prisma.coupon.create({
      data: {
        tenantId: auth.tenantId,
        code,
        type,
        value: body.value,
        description: body.description?.trim() || null,
        minOrderValue: body.minOrderValue ?? null,
        maxDiscount: body.maxDiscount ?? null,
        usageLimit: body.usageLimit ?? null,
        userUsageLimit: body.userUsageLimit ?? 1,
        validFrom,
        validUntil,
      },
      select: couponSelect,
    })
    return NextResponse.json({ coupon }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant-app/coupons]', e)
    return NextResponse.json({ error: 'Erro ao criar cupom' }, { status: 500 })
  }
}
