import { NextRequest, NextResponse } from 'next/server'
import { CouponType } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import {
  getConversationRecoveryStats,
  sanitizeWhatsappRecoveryIdleMinutes,
} from '@/lib/whatsapp/conversation-recovery'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappRecovery')
    if (auth instanceof Response) return auth
    const { tenantId } = auth
    const stats = await getConversationRecoveryStats(tenantId)
    return NextResponse.json(stats)
  } catch (e) {
    console.error('[GET /api/tenant/whatsapp-recovery]', e)
    return NextResponse.json({ error: 'Erro ao carregar recuperador' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'whatsappRecovery')
    if (auth instanceof Response) return auth
    const { tenantId } = auth
    const body = await request.json().catch(() => ({}))
    const data: Record<string, unknown> = {}
    if (body.enabled !== undefined) data.whatsappRecoveryEnabled = Boolean(body.enabled)
    if (body.idleMinutes !== undefined) {
      data.whatsappRecoveryIdleMinutes = sanitizeWhatsappRecoveryIdleMinutes(body.idleMinutes)
    }
    if (body.couponId !== undefined) {
      const id = body.couponId ? String(body.couponId) : null
      if (id) {
        const exists = await prisma.coupon.findFirst({
          where: { id, tenantId },
          select: { id: true },
        })
        if (!exists) {
          return NextResponse.json({ error: 'Cupom não encontrado' }, { status: 404 })
        }
      }
      data.whatsappRecoveryCouponId = id
    }
    if (Object.keys(data).length > 0) {
      await prisma.tenant.update({ where: { id: tenantId }, data })
    }
    const stats = await getConversationRecoveryStats(tenantId)
    return NextResponse.json(stats)
  } catch (e) {
    console.error('[PUT /api/tenant/whatsapp-recovery]', e)
    return NextResponse.json({ error: 'Erro ao salvar' }, { status: 500 })
  }
}
