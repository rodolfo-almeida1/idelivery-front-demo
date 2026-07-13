/**
 * API simplificada do Editor de Cardápio.
 * Cria ou atualiza um produto com os campos que o editor inline precisa.
 * Mantém total compatibilidade com produtos já existentes (não sobrescreve BuildYourOwn nem extras legados).
 */
import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { parseMenuComplementLibrary } from '@/lib/menu/menu-complement-library'
import { syncComplementLibraryToProduct } from '@/lib/menu/sync-complement-library-to-product'
import { normalizeAvailabilityMode, sanitizeAvailabilitySchedule } from '@/lib/menu/availability'
import { normalizeMenuCatalogVisibility } from '@/lib/menu/menu-catalog-visibility'
import { resolveVariantGroupForSave } from '@/lib/menu/product-variant-groups'

function parseMoney(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : 0
  }
  if (!raw) return 0
  const digits = String(raw).replace(/\D/g, '')
  if (digits.length > 0) {
    return Math.round(parseInt(digits.slice(0, 14), 10)) / 100
  }
  const n = parseFloat(String(raw).replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0
}

function normalizeSalesChannel(raw: unknown): 'BOTH' | 'RETAIL' | 'PARTY_PREORDER' {
  return raw === 'RETAIL' || raw === 'PARTY_PREORDER' ? raw : 'BOTH'
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getSessionWithTenant(request)
    if (!session?.user || !tenantId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const body = await request.json()
    const {
      id,
      categoryId,
      name,
      description,
      image,
      price,
      comparePrice,
      discountPercent,
      catalogDiscountType,
      discountFixedAmount,
      status,
      tags,
      variants,
      isFeatured,
      complementGroupIds,
      availabilityEnabled,
      availabilitySchedule,
      availabilityMode,
      menuVisibility,
      freeDelivery,
      salesChannel,
      partyUnitCount,
    } = body

    if (!categoryId || !name?.trim()) {
      return NextResponse.json({ error: 'categoryId e name são obrigatórios' }, { status: 400 })
    }

    // Confirma que a categoria pertence ao tenant
    const category = await prisma.category.findFirst({
      where: { id: categoryId, tenantId },
    })
    if (!category) {
      return NextResponse.json({ error: 'Categoria não encontrada' }, { status: 404 })
    }

    const isActive = status !== 'INACTIVE'
    const isOutOfStock = status === 'OUT_OF_STOCK'
    const parsedPrice = parseMoney(price)
    const discountTypeRaw =
      catalogDiscountType === 'FIXED' || catalogDiscountType === 'PERCENTAGE'
        ? catalogDiscountType
        : null
    const parsedFixed =
      discountFixedAmount != null && discountFixedAmount !== ''
        ? Math.max(0, parseFloat(String(discountFixedAmount)) || 0)
        : null
    const parsedDiscountPercent =
      discountPercent != null && discountPercent !== ''
        ? Math.min(99, Math.max(0, parseFloat(String(discountPercent)) || 0))
        : null
    const effectiveDiscountType =
      discountTypeRaw ??
      (parsedFixed != null && parsedFixed > 0
        ? 'FIXED'
        : parsedDiscountPercent != null && parsedDiscountPercent > 0
          ? 'PERCENTAGE'
          : null)
    const effectiveDiscountPercent =
      effectiveDiscountType === 'PERCENTAGE' && parsedDiscountPercent != null && parsedDiscountPercent > 0
        ? parsedDiscountPercent
        : null
    const effectiveFixedAmount =
      effectiveDiscountType === 'FIXED' && parsedFixed != null && parsedFixed > 0 ? parsedFixed : null
    const parsedCompare =
      comparePrice != null && comparePrice !== ''
        ? typeof comparePrice === 'number'
          ? comparePrice
          : parseMoney(comparePrice)
        : null
    const safeTags = Array.isArray(tags) ? tags.filter((t: string) => typeof t === 'string') : []
    const featured = Boolean(isFeatured)
    const availabilityProvided =
      availabilitySchedule !== undefined || availabilityEnabled !== undefined
    const safeSchedule = sanitizeAvailabilitySchedule(availabilitySchedule)
    const hasAvailability =
      typeof availabilityEnabled === 'boolean'
        ? availabilityEnabled && safeSchedule.length > 0
        : safeSchedule.length > 0
    const safeAvailabilityMode = normalizeAvailabilityMode(availabilityMode, 'HIDE')
    const safeMenuVisibility = normalizeMenuCatalogVisibility(
      typeof menuVisibility === 'string' ? menuVisibility : undefined
    )
    const safeSalesChannel = normalizeSalesChannel(salesChannel)
    const safePartyUnitCount = Math.max(1, Math.floor(Number(partyUnitCount || 1)))
    const availabilityData = availabilityProvided
      ? {
          availabilityEnabled: hasAvailability,
          availabilitySchedule: hasAvailability ? safeSchedule : [],
          availabilityMode: hasAvailability ? safeAvailabilityMode : 'INHERIT',
        }
      : {}

    /** URL da imagem: null ou string vazia = remover; undefined = manter a atual (compat.) */
    const resolveImageForUpdate = (
      incoming: unknown,
      current: string | null | undefined
    ): string | null => {
      if (incoming === undefined) return current ?? null
      if (incoming === null) return null
      const s = String(incoming).trim()
      return s.length ? s : null
    }

    let productId = id as string | undefined

    if (productId) {
      // Update — confirma que pertence ao tenant
      const existing = await prisma.product.findFirst({
        where: { id: productId, tenantId },
      })
      if (!existing) {
        return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
      }
      await prisma.product.update({
        where: { id: productId },
        data: {
          name: name.trim(),
          description: description?.trim() || null,
          image: resolveImageForUpdate(image, existing.image),
          price: parsedPrice,
          // Mantém base do "Monte do seu jeito" alinhada ao preço editado (evita lista ≠ modal).
          ...(existing.isBuildYourOwn && parsedPrice >= 0.01
            ? { buildYourOwnBasePrice: parsedPrice }
            : {}),
          comparePrice: parsedCompare,
          discountPercent: effectiveDiscountPercent,
          catalogDiscountType: effectiveDiscountType,
          discountFixedAmount: effectiveFixedAmount,
          isActive,
          isFeatured: featured,
          // isOutOfStock não está no schema diretamente, guardamos via tag
          tags: isOutOfStock
            ? Array.from(new Set([...safeTags, '__out_of_stock__']))
            : safeTags.filter((t: string) => t !== '__out_of_stock__'),
          categoryId,
          menuVisibility: safeMenuVisibility,
          salesChannel: safeSalesChannel,
          partyUnitCount: safePartyUnitCount,
          ...(typeof freeDelivery === 'boolean' ? { freeDelivery } : {}),
          ...availabilityData,
        },
      })
    } else {
      const maxRow = await prisma.product.findFirst({
        where: { categoryId, tenantId },
        orderBy: { order: 'desc' },
        select: { order: true },
      })
      const nextOrder = (maxRow?.order ?? -1) + 1

      // Create
      const created = await prisma.product.create({
        data: {
          name: name.trim(),
          description: description?.trim() || null,
          image:
            image == null || (typeof image === 'string' && image.trim() === '')
              ? null
              : String(image).trim(),
          price: parsedPrice,
          comparePrice: parsedCompare,
          discountPercent: effectiveDiscountPercent,
          catalogDiscountType: effectiveDiscountType,
          discountFixedAmount: effectiveFixedAmount,
          isActive,
          isFeatured: featured,
          tags: isOutOfStock
            ? Array.from(new Set([...safeTags, '__out_of_stock__']))
            : safeTags.filter((t: string) => t !== '__out_of_stock__'),
          categoryId,
          tenantId,
          order: nextOrder,
          menuVisibility: safeMenuVisibility,
          salesChannel: safeSalesChannel,
          partyUnitCount: safePartyUnitCount,
          freeDelivery: typeof freeDelivery === 'boolean' ? freeDelivery : false,
          ...availabilityData,
        },
      })
      productId = created.id
    }

    // Salva variantes (tamanhos do sabor de pizza) — lista vazia não desativa variantes existentes
    if (Array.isArray(variants) && variants.length > 0 && productId) {
      const keepIds = variants.filter((v: { id?: string }) => v.id).map((v: { id: string }) => v.id)
      // Desativa os que saíram
      await prisma.productVariant.updateMany({
        where: { productId, id: { notIn: keepIds } },
        data: { isActive: false },
      })
      for (const v of variants as {
        id?: string
        name: string
        price: number | string
        variantGroup?: string
        bulkPricingGroupId?: string | null
      }[]) {
        const bulkPricingGroupId =
          typeof v.bulkPricingGroupId === 'string' && v.bulkPricingGroupId.trim()
            ? v.bulkPricingGroupId.trim()
            : null
        const variantGroup =
          resolveVariantGroupForSave(v.name, v.variantGroup, { bulkPricingGroupId }) ?? 'Tamanho'

        if (v.id) {
          await prisma.productVariant.update({
            where: { id: v.id },
            data: {
              name: v.name,
              price: parseMoney(v.price),
              isActive: true,
              variantGroup,
              bulkPricingGroupId,
            },
          })
        } else if (v.name?.trim()) {
          await prisma.productVariant.create({
            data: {
              name: v.name.trim(),
              price: parseMoney(v.price),
              variantGroup,
              bulkPricingGroupId,
              productId: productId as string,
            },
          })
        }
      }
    }

    // Complementos da biblioteca vinculados ao produto
    if (productId && Array.isArray(complementGroupIds)) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { menuComplementLibrary: true },
      })
      const library = parseMenuComplementLibrary(tenant?.menuComplementLibrary)
      await syncComplementLibraryToProduct(prisma, productId, complementGroupIds, library)
    }

    const product = await prisma.product.findFirst({
      where: { id: productId },
      include: {
        variants: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            price: true,
            variantGroup: true,
            bulkPricingGroupId: true,
          },
        },
      },
    })

    return NextResponse.json({ product })
  } catch (error) {
    console.error('[menu-editor/products] error', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro interno' },
      { status: 500 }
    )
  }
}
