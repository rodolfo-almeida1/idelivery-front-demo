import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { parseQuantityUnitPriceTiers, parseQuantityFlavorLimitTiers } from '@/lib/menu/bulk-quantity-pricing'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const existing = await prisma.bulkPricingGroup.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Grupo não encontrado' }, { status: 404 })
    }

    const body = await request.json()
    const data: {
      name?: string
      mixFlavors?: boolean
      quantityPriceTiers?: ReturnType<typeof parseQuantityUnitPriceTiers>
      quantityFlavorLimits?: ReturnType<typeof parseQuantityFlavorLimitTiers>
    } = {}

    if (typeof body.name === 'string' && body.name.trim()) {
      data.name = body.name.trim()
    }
    if (body.mixFlavors !== undefined) {
      data.mixFlavors = body.mixFlavors !== false
    }
    if (body.quantityPriceTiers !== undefined) {
      const tiers = parseQuantityUnitPriceTiers(body.quantityPriceTiers)
      if (tiers.length === 0) {
        return NextResponse.json({ error: 'Informe ao menos uma faixa de preço' }, { status: 400 })
      }
      data.quantityPriceTiers = tiers
    }
    if (body.quantityFlavorLimits !== undefined) {
      data.quantityFlavorLimits = parseQuantityFlavorLimitTiers(body.quantityFlavorLimits)
    }

    const group = await prisma.bulkPricingGroup.update({
      where: { id: params.id },
      data,
      include: { _count: { select: { variants: true } } },
    })

    return NextResponse.json({
      group: {
        id: group.id,
        name: group.name,
        mixFlavors: group.mixFlavors,
        quantityPriceTiers: parseQuantityUnitPriceTiers(group.quantityPriceTiers),
        quantityFlavorLimits: parseQuantityFlavorLimitTiers(group.quantityFlavorLimits),
        variantsCount: group._count.variants,
      },
    })
  } catch (error) {
    console.error('[PATCH bulk-pricing-groups]', error)
    return NextResponse.json({ error: 'Erro ao atualizar grupo de atacado' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { tenantId } = await getSessionWithTenant(request)
    if (!tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const existing = await prisma.bulkPricingGroup.findFirst({
      where: { id: params.id, tenantId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Grupo não encontrado' }, { status: 404 })
    }

    await prisma.bulkPricingGroup.delete({ where: { id: params.id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[DELETE bulk-pricing-groups]', error)
    return NextResponse.json({ error: 'Erro ao excluir grupo de atacado' }, { status: 500 })
  }
}
