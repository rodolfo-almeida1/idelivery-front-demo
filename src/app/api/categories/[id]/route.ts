import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma/client'
import { normalizeAvailabilityMode, sanitizeAvailabilitySchedule } from '@/lib/menu/availability'

function normalizeSalesChannel(raw: unknown): 'BOTH' | 'RETAIL' | 'PARTY_PREORDER' {
  return raw === 'RETAIL' || raw === 'PARTY_PREORDER' ? raw : 'BOTH'
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const category = await prisma.category.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    return NextResponse.json({ category })
  } catch (error) {
    console.error('Error fetching category:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar categoria' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const existing = await prisma.category.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!existing) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const body = await request.json()
    const {
      name,
      description,
      order,
      isActive,
      availabilityEnabled,
      availabilitySchedule,
      availabilityMode,
      pizzaMultiFlavorEnabled,
      pizzaMultiFlavorMaxSlots,
      pizzaMultiFlavorPricingMode,
      pizzaMultiFlavorRestrictToSameCategory,
      menuTemplateKey,
      defaultOptionGroups,
      salaoAutoSendKitchen,
      salaoPrepDestination,
      freeDelivery,
      salesChannel,
    } = body

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return NextResponse.json(
        { error: 'Nome da categoria é obrigatório (mín. 2 caracteres)' },
        { status: 400 }
      )
    }

    const maxSlotsRaw =
      typeof pizzaMultiFlavorMaxSlots === 'number' ? pizzaMultiFlavorMaxSlots : existing.pizzaMultiFlavorMaxSlots
    const maxSlots = Math.min(3, Math.max(2, maxSlotsRaw ?? 3))

    const category = await prisma.category.update({
      where: { id: params.id },
      data: {
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() || null : null,
        order: typeof order === 'number' ? order : existing.order,
        isActive: typeof isActive === 'boolean' ? isActive : existing.isActive,
        availabilityEnabled: typeof availabilityEnabled === 'boolean' ? availabilityEnabled : existing.availabilityEnabled,
        ...(availabilitySchedule === undefined
          ? {}
          : { availabilitySchedule: sanitizeAvailabilitySchedule(availabilitySchedule) }),
        availabilityMode: normalizeAvailabilityMode(availabilityMode, 'HIDE'),
        pizzaMultiFlavorEnabled:
          typeof pizzaMultiFlavorEnabled === 'boolean'
            ? pizzaMultiFlavorEnabled
            : existing.pizzaMultiFlavorEnabled,
        pizzaMultiFlavorMaxSlots: maxSlots,
        pizzaMultiFlavorPricingMode:
          pizzaMultiFlavorPricingMode === 'AVERAGE' || pizzaMultiFlavorPricingMode === 'HIGHEST'
            ? pizzaMultiFlavorPricingMode
            : existing.pizzaMultiFlavorPricingMode,
        pizzaMultiFlavorRestrictToSameCategory:
          typeof pizzaMultiFlavorRestrictToSameCategory === 'boolean'
            ? pizzaMultiFlavorRestrictToSameCategory
            : existing.pizzaMultiFlavorRestrictToSameCategory,
        ...(menuTemplateKey === undefined
          ? {}
          : { menuTemplateKey: typeof menuTemplateKey === 'string' ? menuTemplateKey : null }),
        ...(defaultOptionGroups === undefined
          ? {}
          : {
              defaultOptionGroups:
                Array.isArray(defaultOptionGroups) && defaultOptionGroups.length > 0
                  ? defaultOptionGroups
                  : Prisma.DbNull,
            }),
        ...(typeof salaoAutoSendKitchen === 'boolean'
          ? { salaoAutoSendKitchen }
          : {}),
        ...(salaoPrepDestination === 'KITCHEN' ||
        salaoPrepDestination === 'BAR' ||
        salaoPrepDestination === 'NONE'
          ? {
              salaoPrepDestination,
              salaoAutoSendKitchen: salaoPrepDestination === 'KITCHEN',
            }
          : typeof salaoAutoSendKitchen === 'boolean'
            ? {
                salaoPrepDestination: salaoAutoSendKitchen ? 'KITCHEN' : existing.salaoPrepDestination,
              }
            : {}),
        ...(typeof freeDelivery === 'boolean' ? { freeDelivery } : {}),
        ...(salesChannel === undefined ? {} : { salesChannel: normalizeSalesChannel(salesChannel) }),
      },
    })

    return NextResponse.json({ category })
  } catch (error) {
    console.error('Error updating category:', error)
    return NextResponse.json(
      { error: 'Erro ao atualizar categoria' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)

    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const existing = await prisma.category.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!existing) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const deletedProducts = await prisma.$transaction(async (tx) => {
      const { count } = await tx.product.deleteMany({
        where: { categoryId: params.id, tenantId },
      })
      await tx.category.delete({ where: { id: params.id } })
      return count
    })

    return NextResponse.json({ success: true, deletedProducts })
  } catch (error) {
    console.error('Error deleting category:', error)
    return NextResponse.json(
      { error: 'Erro ao excluir categoria' },
      { status: 500 }
    )
  }
}
