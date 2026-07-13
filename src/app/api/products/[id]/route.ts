import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { normalizeAvailabilityMode, sanitizeAvailabilitySchedule } from '@/lib/menu/availability'
import { resolveVariantGroupForSave } from '@/lib/menu/product-variant-groups'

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
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const product = await prisma.product.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
      include: {
        variants: {
          where: { isActive: true },
          include: {
            bulkPricingGroup: {
              select: {
                id: true,
                mixFlavors: true,
                quantityPriceTiers: true,
                quantityFlavorLimits: true,
              },
            },
          },
        },
        extras: {
          where: { isActive: true },
        },
        category: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    if (!product) {
      return NextResponse.json(
        { error: 'Produto não encontrado' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      product: {
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        comparePrice: product.comparePrice,
        discountPercent: product.discountPercent,
        catalogDiscountType: product.catalogDiscountType,
        discountFixedAmount: product.discountFixedAmount,
        image: product.image,
        isActive: product.isActive,
        isFeatured: product.isFeatured,
        availabilityEnabled: product.availabilityEnabled ?? false,
        availabilitySchedule: Array.isArray(product.availabilitySchedule) ? product.availabilitySchedule : [],
        availabilityMode: product.availabilityMode ?? 'INHERIT',
        isBuildYourOwn: product.isBuildYourOwn ?? false,
        autoScrollGroups: product.autoScrollGroups ?? false,
        buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel ?? null,
        buildYourOwnBasePrice: product.buildYourOwnBasePrice ?? null,
        buildYourOwnMinRecheios: product.buildYourOwnMinRecheios ?? null,
        buildYourOwnMaxRecheiosIncluded: product.buildYourOwnMaxRecheiosIncluded ?? null,
        buildYourOwnPricePerExtraRecheio: product.buildYourOwnPricePerExtraRecheio ?? null,
        buildYourOwnMaxExtrasIncluded: product.buildYourOwnMaxExtrasIncluded ?? null,
        buildYourOwnPricePerExtraAdicional: product.buildYourOwnPricePerExtraAdicional ?? null,
        buildYourOwnCustomGroups: Array.isArray(product.buildYourOwnCustomGroups) ? product.buildYourOwnCustomGroups : [],
        order: product.order,
        categoryId: product.categoryId,
        trackStock: product.trackStock,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
        tags: product.tags || [],
        freeDelivery: product.freeDelivery ?? false,
        salesChannel: product.salesChannel ?? 'BOTH',
        partyUnitCount: product.partyUnitCount ?? 1,
        variants: product.variants.map((v) => ({
          id: v.id,
          name: v.name,
          price: v.price,
          variantGroup: v.variantGroup,
          bulkPricingGroupId: v.bulkPricingGroupId,
          bulkPricingGroup: v.bulkPricingGroup
            ? {
                id: v.bulkPricingGroup.id,
                mixFlavors: v.bulkPricingGroup.mixFlavors,
                quantityPriceTiers: v.bulkPricingGroup.quantityPriceTiers,
                quantityFlavorLimits: v.bulkPricingGroup.quantityFlavorLimits,
              }
            : null,
        })),
        extras: product.extras.map((e) => ({
          id: e.id,
          name: e.name,
          price: e.price,
          kind: e.kind,
          groupKey: e.groupKey,
          isOutOfStock: e.isOutOfStock ?? false,
          chargeEvenIfIncluded: e.chargeEvenIfIncluded ?? false,
        })),
      },
    })
  } catch (error) {
    console.error('Error fetching product:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar produto' },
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
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const {
      name,
      description,
      image,
      price,
      comparePrice,
      discountPercent,
      catalogDiscountType,
      discountFixedAmount,
      isActive,
      isFeatured,
      availabilityEnabled,
      availabilitySchedule,
      availabilityMode,
      isBuildYourOwn,
      autoScrollGroups,
      buildYourOwnRecheiosLabel,
      buildYourOwnBasePrice,
      buildYourOwnMinRecheios,
      buildYourOwnMaxRecheiosIncluded,
      buildYourOwnPricePerExtraRecheio,
      buildYourOwnMaxExtrasIncluded,
      buildYourOwnPricePerExtraAdicional,
      buildYourOwnCustomGroups,
      order,
      categoryId,
      trackStock,
      stockQty,
      lowStockThreshold,
      variants,
      extras,
      freeDelivery,
      salesChannel,
      partyUnitCount,
    } = body

    // Verifica se o produto existe e pertence ao tenant
    const existingProduct = await prisma.product.findFirst({
      where: {
        id: params.id,
        tenantId,
      },
    })

    if (!existingProduct) {
      return NextResponse.json(
        { error: 'Produto não encontrado' },
        { status: 404 }
      )
    }

    // Atualiza o produto
    const updatedProduct = await prisma.product.update({
      where: { id: params.id },
      data: {
        name,
        description: description || null,
        image: image || null,
        price,
        comparePrice: comparePrice ?? null,
        ...(discountPercent !== undefined ||
        catalogDiscountType !== undefined ||
        discountFixedAmount !== undefined
          ? {
              discountPercent:
                discountPercent != null && discountPercent !== ''
                  ? Math.min(99, Math.max(0, parseFloat(String(discountPercent)) || 0)) || null
                  : null,
              catalogDiscountType:
                catalogDiscountType === 'FIXED' || catalogDiscountType === 'PERCENTAGE'
                  ? catalogDiscountType
                  : null,
              discountFixedAmount:
                discountFixedAmount != null && discountFixedAmount !== ''
                  ? Math.max(0, parseFloat(String(discountFixedAmount)) || 0) || null
                  : null,
            }
          : {}),
        isActive: isActive ?? true,
        isFeatured: isFeatured ?? false,
        availabilityEnabled: Boolean(availabilityEnabled),
        ...(availabilitySchedule === undefined
          ? {}
          : { availabilitySchedule: sanitizeAvailabilitySchedule(availabilitySchedule) }),
        availabilityMode: normalizeAvailabilityMode(availabilityMode, 'INHERIT'),
        isBuildYourOwn: isBuildYourOwn ?? false,
        autoScrollGroups: autoScrollGroups ?? false,
        buildYourOwnRecheiosLabel: typeof buildYourOwnRecheiosLabel === 'string' ? (buildYourOwnRecheiosLabel.trim() || null) : null,
        buildYourOwnBasePrice:
          (isBuildYourOwn ?? false) && Number(price) >= 0.01
            ? Number(price)
            : buildYourOwnBasePrice != null
              ? Number(buildYourOwnBasePrice)
              : null,
        buildYourOwnMinRecheios: buildYourOwnMinRecheios != null ? Number(buildYourOwnMinRecheios) : null,
        buildYourOwnMaxRecheiosIncluded: buildYourOwnMaxRecheiosIncluded != null ? Number(buildYourOwnMaxRecheiosIncluded) : null,
        buildYourOwnPricePerExtraRecheio: buildYourOwnPricePerExtraRecheio != null ? Number(buildYourOwnPricePerExtraRecheio) : null,
        buildYourOwnMaxExtrasIncluded: buildYourOwnMaxExtrasIncluded != null ? Number(buildYourOwnMaxExtrasIncluded) : null,
        buildYourOwnPricePerExtraAdicional: buildYourOwnPricePerExtraAdicional != null ? Number(buildYourOwnPricePerExtraAdicional) : null,
        buildYourOwnCustomGroups: Array.isArray(buildYourOwnCustomGroups) ? buildYourOwnCustomGroups : [],
        order: order || 0,
        categoryId,
        trackStock: trackStock || false,
        stockQty: trackStock && stockQty ? stockQty : null,
        lowStockThreshold: trackStock && lowStockThreshold ? lowStockThreshold : null,
        ...(typeof freeDelivery === 'boolean' ? { freeDelivery } : {}),
        ...(salesChannel === undefined ? {} : { salesChannel: normalizeSalesChannel(salesChannel) }),
        ...(partyUnitCount === undefined
          ? {}
          : { partyUnitCount: Math.max(1, Math.floor(Number(partyUnitCount || 1))) }),
      },
    })

    // Atualiza variações
    if (variants && Array.isArray(variants)) {
      // Remove variações que não estão mais na lista
      const variantIds = variants.filter((v: any) => v.id).map((v: any) => v.id)
      await prisma.productVariant.updateMany({
        where: {
          productId: params.id,
          id: { notIn: variantIds },
        },
        data: { isActive: false },
      })

      // Atualiza ou cria variações
      for (const variant of variants) {
        const bulkPricingGroupId =
          typeof variant.bulkPricingGroupId === 'string' && variant.bulkPricingGroupId.trim()
            ? variant.bulkPricingGroupId.trim()
            : null
        const variantGroup = resolveVariantGroupForSave(variant.name, variant.variantGroup, {
          bulkPricingGroupId,
        })

        if (variant.id) {
          // Atualiza variação existente
          await prisma.productVariant.update({
            where: { id: variant.id },
            data: {
              name: variant.name,
              variantGroup,
              price: variant.price || 0,
              bulkPricingGroupId,
              isActive: true,
            },
          })
        } else if (variant.name) {
          // Cria nova variação
          await prisma.productVariant.create({
            data: {
              name: variant.name,
              variantGroup,
              price: variant.price || 0,
              bulkPricingGroupId,
              productId: params.id,
            },
          })
        }
      }
    }

    // Atualiza extras
    if (extras && Array.isArray(extras)) {
      // Remove extras que não estão mais na lista
      const extraIds = extras.filter((e: any) => e.id).map((e: any) => e.id)
      await prisma.productExtra.updateMany({
        where: {
          productId: params.id,
          id: { notIn: extraIds },
        },
        data: { isActive: false },
      })

      // Atualiza ou cria extras
      for (const extra of extras) {
        if (extra.id) {
          // Atualiza extra existente
          await prisma.productExtra.update({
            where: { id: extra.id },
            data: {
              name: extra.name,
              price: extra.price || 0,
              kind: extra.kind || null,
              groupKey: extra.groupKey || null,
              isOutOfStock: extra.isOutOfStock ?? false,
              chargeEvenIfIncluded: extra.chargeEvenIfIncluded ?? false,
              isActive: true,
            },
          })
        } else if (extra.name) {
          // Cria novo extra
          await prisma.productExtra.create({
            data: {
              name: extra.name,
              price: extra.price || 0,
              kind: extra.kind || null,
              groupKey: extra.groupKey || null,
              isOutOfStock: extra.isOutOfStock ?? false,
              chargeEvenIfIncluded: extra.chargeEvenIfIncluded ?? false,
              productId: params.id,
            },
          })
        }
      }
    }

    return NextResponse.json({
      success: true,
      product: updatedProduct,
    })
  } catch (error: any) {
    console.error('Error updating product:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao atualizar produto' },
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
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const { id } = params

    const product = await prisma.product.findFirst({
      where: {
        id,
        tenantId,
      },
    })

    if (!product) {
      return NextResponse.json(
        { error: 'Produto não encontrado' },
        { status: 404 }
      )
    }

    await prisma.product.delete({
      where: { id },
    })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Error deleting product:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao excluir produto' },
      { status: 500 }
    )
  }
}
