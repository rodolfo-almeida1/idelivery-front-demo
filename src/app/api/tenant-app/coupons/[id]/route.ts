import { NextRequest, NextResponse } from 'next/server'
import { CouponStatus, CouponType } from '@prisma/client'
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

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const coupon = await prisma.coupon.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
      select: couponSelect,
    })
    if (!coupon) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })
    return NextResponse.json({ coupon })
  } catch (e) {
    console.error('[GET /api/tenant-app/coupons/[id]]', e)
    return NextResponse.json({ error: 'Erro ao carregar cupom' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await prisma.coupon.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
    })
    if (!existing) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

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
      status?: string
    }

    if (body.code != null) {
      const upper = body.code.trim().toUpperCase()
      if (upper !== existing.code) {
        const clash = await prisma.coupon.findFirst({
          where: { tenantId: auth.tenantId, code: upper },
        })
        if (clash) return NextResponse.json({ error: 'Código já existe' }, { status: 409 })
      }
    }

    const type =
      body.type != null ? (body.type === 'FIXED' ? CouponType.FIXED : CouponType.PERCENTAGE) : undefined
    const nextType = type ?? existing.type
    const nextValue = body.value != null ? body.value : existing.value
    if (nextType === CouponType.PERCENTAGE && nextValue > 100) {
      return NextResponse.json({ error: 'Percentual máximo 100' }, { status: 400 })
    }

    let status: CouponStatus | undefined
    if (body.status === 'ACTIVE' || body.status === 'INACTIVE' || body.status === 'EXPIRED') {
      status = body.status as CouponStatus
    }

    const coupon = await prisma.coupon.update({
      where: { id: params.id },
      data: {
        ...(body.code != null && { code: body.code.trim().toUpperCase() }),
        ...(type != null && { type }),
        ...(body.value != null && { value: body.value }),
        ...(body.description !== undefined && { description: body.description?.trim() || null }),
        ...(body.minOrderValue !== undefined && { minOrderValue: body.minOrderValue }),
        ...(body.maxDiscount !== undefined && { maxDiscount: body.maxDiscount }),
        ...(body.usageLimit !== undefined && { usageLimit: body.usageLimit }),
        ...(body.userUsageLimit !== undefined && { userUsageLimit: body.userUsageLimit }),
        ...(typeof body.validFrom === 'string' &&
          body.validFrom.trim() && { validFrom: new Date(body.validFrom) }),
        ...(body.validUntil !== undefined && {
          validUntil:
            typeof body.validUntil === 'string' && body.validUntil.trim()
              ? new Date(body.validUntil)
              : null,
        }),
        ...(status != null && { status }),
      },
      select: couponSelect,
    })
    return NextResponse.json({ coupon })
  } catch (e) {
    console.error('[PATCH /api/tenant-app/coupons/[id]]', e)
    return NextResponse.json({ error: 'Erro ao atualizar cupom' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getTenantAppAuthFromRequest(request)
    if (!auth) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const existing = await prisma.coupon.findFirst({
      where: { id: params.id, tenantId: auth.tenantId },
    })
    if (!existing) return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })

    await prisma.coupon.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[DELETE /api/tenant-app/coupons/[id]]', e)
    return NextResponse.json({ error: 'Erro ao excluir cupom' }, { status: 500 })
  }
}
