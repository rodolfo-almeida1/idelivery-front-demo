import { NextRequest, NextResponse } from 'next/server'
import { CouponType } from '@prisma/client'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import { endOfCurrentMonth, getConversationRecoveryStats } from '@/lib/whatsapp/conversation-recovery'

type CouponBodyType = 'FIXED' | 'PERCENTAGE'

export async function POST(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const code = String(body.code || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '')
    if (!code || code.length < 3) {
      return NextResponse.json({ error: 'Informe um código válido (mín. 3 caracteres).' }, { status: 400 })
    }

    const typeRaw = String(body.type || 'FIXED').toUpperCase() as CouponBodyType
    const type = typeRaw === 'PERCENTAGE' ? CouponType.PERCENTAGE : CouponType.FIXED

    const value = Number(body.value)
    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json({ error: 'Valor do desconto inválido.' }, { status: 400 })
    }
    if (type === CouponType.PERCENTAGE && value > 100) {
      return NextResponse.json({ error: 'Percentual máximo é 100.' }, { status: 400 })
    }

    const minOrderValue =
      body.minOrderValue === '' || body.minOrderValue == null
        ? null
        : Math.max(0, Number(body.minOrderValue))
    const weeklyLimit = Math.max(0, Math.round(Number(body.weeklyUsageLimit ?? 0)))
    const usageLimit = weeklyLimit > 0 ? weeklyLimit : null

    const duplicate = await prisma.coupon.findFirst({
      where: { tenantId, code },
      select: { id: true },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'Este código já existe. Escolha outro.' }, { status: 409 })
    }

    const previousId = (
      await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { whatsappRecoveryCouponId: true },
      })
    )?.whatsappRecoveryCouponId

    if (previousId) {
      await prisma.coupon.updateMany({
        where: { id: previousId, tenantId },
        data: { status: 'INACTIVE' },
      })
    }

    const coupon = await prisma.coupon.create({
      data: {
        tenantId,
        code,
        type,
        value,
        description: 'Cupom do recuperador de conversas (WhatsApp)',
        minOrderValue: minOrderValue && minOrderValue > 0 ? minOrderValue : null,
        usageLimit,
        userUsageLimit: 1,
        validFrom: new Date(),
        validUntil: endOfCurrentMonth(),
        status: 'ACTIVE',
      },
    })

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        whatsappRecoveryCouponId: coupon.id,
        whatsappRecoveryEnabled: true,
      },
    })

    const stats = await getConversationRecoveryStats(tenantId)
    return NextResponse.json({ coupon, stats }, { status: 201 })
  } catch (e) {
    console.error('[POST /api/tenant/whatsapp-recovery/coupon]', e)
    return NextResponse.json({ error: 'Erro ao criar cupom de incentivo' }, { status: 500 })
  }
}
