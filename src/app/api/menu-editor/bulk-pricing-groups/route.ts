import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { parseQuantityUnitPriceTiers, parseQuantityFlavorLimitTiers } from '@/lib/menu/bulk-quantity-pricing'

export async function GET(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const [groups, tenant] = await Promise.all([
      prisma.bulkPricingGroup.findMany({
        where: { tenantId },
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { variants: true } },
        },
      }),
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { businessType: true },
      }),
    ])

    return NextResponse.json({
      businessType: tenant?.businessType ?? null,
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        mixFlavors: g.mixFlavors,
        quantityPriceTiers: parseQuantityUnitPriceTiers(g.quantityPriceTiers),
        quantityFlavorLimits: parseQuantityFlavorLimitTiers(g.quantityFlavorLimits),
        variantsCount: g._count.variants,
      })),
    })
  } catch (error) {
    console.error('[GET bulk-pricing-groups]', error)
    return NextResponse.json({ error: 'Erro ao listar grupos de atacado' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) {
      return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
    }

    const tiers = parseQuantityUnitPriceTiers(body.quantityPriceTiers)
    if (tiers.length === 0) {
      return NextResponse.json({ error: 'Informe ao menos uma faixa de preço' }, { status: 400 })
    }

    const flavorLimits = parseQuantityFlavorLimitTiers(body.quantityFlavorLimits)

    const group = await prisma.bulkPricingGroup.create({
      data: {
        tenantId,
        name,
        mixFlavors: body.mixFlavors !== false,
        quantityPriceTiers: tiers,
        quantityFlavorLimits: flavorLimits,
      },
    })

    return NextResponse.json({
      group: {
        id: group.id,
        name: group.name,
        mixFlavors: group.mixFlavors,
        quantityPriceTiers: tiers,
        quantityFlavorLimits: flavorLimits,
        variantsCount: 0,
      },
    })
  } catch (error) {
    console.error('[POST bulk-pricing-groups]', error)
    return NextResponse.json({ error: 'Erro ao criar grupo de atacado' }, { status: 500 })
  }
}
