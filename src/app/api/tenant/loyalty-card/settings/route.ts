import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { requireTenantPlanCapability } from '@/lib/subscriptions/require-plan-capability-api'
import { prisma } from '@/lib/prisma/client'
import {
  sanitizeLoyaltyMinOrderValue,
  sanitizeLoyaltyReward,
  sanitizeRequiredOrders,
} from '@/lib/loyalty/customer-loyalty-card'
import {
  buildLoyaltyRewardLabel,
  normalizeLoyaltyRewardType,
  sanitizeLoyaltyRewardAmount,
  tenantRewardSelect,
} from '@/lib/loyalty/loyalty-reward-config'

export async function GET(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        loyaltyCardEnabled: true,
        loyaltyCardRequiredOrders: true,
        loyaltyCardMinOrderValue: true,
        ...tenantRewardSelect,
      },
    })
    if (!tenant) return NextResponse.json({ error: 'Loja não encontrada' }, { status: 404 })

    const [events, activeCustomers] = await Promise.all([
      prisma.customerLoyaltyCardEvent.aggregate({
        where: { tenantId },
        _sum: { stamps: true },
      }),
      prisma.customerLoyaltyCardEvent.groupBy({
        by: ['phone'],
        where: { tenantId },
        _sum: { stamps: true },
        orderBy: { phone: 'asc' },
        take: 500,
      }),
    ])

    const requiredOrders = sanitizeRequiredOrders(tenant.loyaltyCardRequiredOrders)
    const totalStamps = Math.max(0, events._sum.stamps || 0)
    const customersWithProgress = activeCustomers.filter((row) => (row._sum.stamps || 0) > 0)
    const availableRewards = customersWithProgress.reduce(
      (sum, row) => sum + Math.floor(Math.max(0, row._sum.stamps || 0) / requiredOrders),
      0
    )

    return NextResponse.json({
      loyaltyCardEnabled: tenant.loyaltyCardEnabled,
      loyaltyCardRequiredOrders: requiredOrders,
      loyaltyCardReward: tenant.loyaltyCardReward || '',
      loyaltyCardRewardType: tenant.loyaltyCardRewardType || null,
      loyaltyCardRewardAmount: tenant.loyaltyCardRewardAmount ?? null,
      loyaltyCardRewardProductId: tenant.loyaltyCardRewardProductId || null,
      loyaltyCardRewardProductName: tenant.loyaltyCardRewardProduct?.name || null,
      loyaltyCardMinOrderValue: tenant.loyaltyCardMinOrderValue || 0,
      stats: {
        totalStamps,
        customersWithProgress: customersWithProgress.length,
        availableRewards,
      },
    })
  } catch (error) {
    console.error('[GET /api/tenant/loyalty-card/settings]', error)
    return NextResponse.json({ error: 'Erro ao carregar fidelidade.' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireTenantPlanCapability(request, 'marketing')
    if (auth instanceof Response) return auth
    const { tenantId } = auth

const body = await request.json().catch(() => ({}))
    const loyaltyCardEnabled =
      typeof body.loyaltyCardEnabled === 'boolean' ? body.loyaltyCardEnabled : false
    const loyaltyCardRequiredOrders = sanitizeRequiredOrders(body.loyaltyCardRequiredOrders)
    const loyaltyCardMinOrderValue = sanitizeLoyaltyMinOrderValue(body.loyaltyCardMinOrderValue)

    const rewardType = normalizeLoyaltyRewardType(body.loyaltyCardRewardType)
    let loyaltyCardRewardAmount: number | null = null
    let loyaltyCardRewardProductId: string | null = null
    let loyaltyCardReward: string | null = null

    if (loyaltyCardEnabled) {
      if (rewardType === 'MONEY') {
        loyaltyCardRewardAmount = sanitizeLoyaltyRewardAmount(body.loyaltyCardRewardAmount)
        if (loyaltyCardRewardAmount <= 0) {
          return NextResponse.json(
            { error: 'Informe o valor em reais da recompensa.' },
            { status: 400 }
          )
        }
        loyaltyCardReward = buildLoyaltyRewardLabel({
          type: 'MONEY',
          amount: loyaltyCardRewardAmount,
        })
      } else if (rewardType === 'PRODUCT') {
        loyaltyCardRewardProductId = String(body.loyaltyCardRewardProductId || '').trim() || null
        if (!loyaltyCardRewardProductId) {
          return NextResponse.json(
            { error: 'Selecione o produto do cardápio que será a recompensa.' },
            { status: 400 }
          )
        }
        const product = await prisma.product.findFirst({
          where: { id: loyaltyCardRewardProductId, tenantId },
          select: { id: true, name: true },
        })
        if (!product) {
          return NextResponse.json({ error: 'Produto não encontrado no cardápio.' }, { status: 400 })
        }
        loyaltyCardReward = buildLoyaltyRewardLabel({
          type: 'PRODUCT',
          productName: product.name,
        })
      } else {
        const legacyReward = sanitizeLoyaltyReward(body.loyaltyCardReward)
        if (legacyReward.length < 3) {
          return NextResponse.json(
            { error: 'Escolha valor em dinheiro ou um produto do cardápio como recompensa.' },
            { status: 400 }
          )
        }
        loyaltyCardReward = legacyReward
      }
    }

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        loyaltyCardEnabled,
        loyaltyCardRequiredOrders,
        loyaltyCardReward,
        loyaltyCardRewardType: loyaltyCardEnabled ? rewardType : null,
        loyaltyCardRewardAmount: loyaltyCardEnabled && rewardType === 'MONEY' ? loyaltyCardRewardAmount : null,
        loyaltyCardRewardProductId:
          loyaltyCardEnabled && rewardType === 'PRODUCT' ? loyaltyCardRewardProductId : null,
        loyaltyCardMinOrderValue,
      },
      select: {
        loyaltyCardEnabled: true,
        loyaltyCardRequiredOrders: true,
        loyaltyCardReward: true,
        loyaltyCardRewardType: true,
        loyaltyCardRewardAmount: true,
        loyaltyCardRewardProductId: true,
        loyaltyCardMinOrderValue: true,
        loyaltyCardRewardProduct: { select: { name: true } },
      },
    })

    return NextResponse.json({
      success: true,
      ...updated,
      loyaltyCardRewardProductName: updated.loyaltyCardRewardProduct?.name || null,
    })
  } catch (error) {
    console.error('[PATCH /api/tenant/loyalty-card/settings]', error)
    return NextResponse.json({ error: 'Erro ao salvar fidelidade.' }, { status: 500 })
  }
}
