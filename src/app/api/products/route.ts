import { NextRequest, NextResponse } from 'next/server'
import { getSessionWithTenant } from '@/lib/auth/impersonation'
import { prisma } from '@/lib/prisma/client'
import { stripProductEditorMetaTags } from '@/lib/menu/product-editor-meta'

function publicProductTags(tags: unknown): string[] {
  const raw = Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string') : []
  return stripProductEditorMetaTags(raw).filter((t) => t !== '__out_of_stock__')
}

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId: effectiveTenantId } = await getSessionWithTenant(request)

    if (!session?.user || !effectiveTenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 401 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const tenantId = searchParams.get('tenantId') || effectiveTenantId
    const includeInactive = searchParams.get('includeInactive') === 'true'
    const productId = searchParams.get('id')

    // Verifica se o tenantId efetivo corresponde ao enviado
    if (tenantId !== effectiveTenantId) {
      return NextResponse.json(
        { error: 'Não autorizado' },
        { status: 403 }
      )
    }

    const products = await prisma.product.findMany({
      where: {
        tenantId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        variants: {
          where: { isActive: true },
        },
        extras: {
          where: { isActive: true },
        },
        category: {
          select: {
            id: true,
            name: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
          },
        },
      },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    })
    
    // Se foi solicitado um produto específico, retorna apenas ele
    if (productId) {
      const product = products.find(p => p.id === productId)
      if (!product) {
        return NextResponse.json(
          { error: 'Produto não encontrado' },
          { status: 404 }
        )
      }
      return NextResponse.json({
        products: [{
          id: product.id,
          name: product.name,
          description: product.description,
          price: product.price,
          comparePrice: product.comparePrice,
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
          order: product.order ?? 0,
          categoryId: product.categoryId,
          trackStock: false,
          stockQty: null,
          lowStockThreshold: null,
          tags: publicProductTags(product.tags),
          salesChannel: product.salesChannel ?? 'BOTH',
          partyUnitCount: product.partyUnitCount ?? 1,
          category: product.category,
          variants: product.variants.map((v) => ({
            id: v.id,
            name: v.name,
            price: v.price,
            variantGroup: v.variantGroup,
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
        }],
      })
    }

    // Preço a exibir: para "Montar do seu jeito" com price=0, usa buildYourOwnBasePrice
    const withDisplayPrice = (p: (typeof products)[0]) => {
      const price = Number(p.price)
      const basePrice = p.buildYourOwnBasePrice != null ? Number(p.buildYourOwnBasePrice) : null
      const isBuildYourOwn = p.isBuildYourOwn ?? false
      const displayPrice =
        isBuildYourOwn && (price === 0 || price < 0.01) && basePrice != null && !Number.isNaN(basePrice)
          ? basePrice
          : price
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        price: p.price,
        displayPrice,
        comparePrice: p.comparePrice,
        image: p.image,
        isActive: p.isActive,
        isFeatured: p.isFeatured,
        availabilityEnabled: p.availabilityEnabled ?? false,
        availabilitySchedule: Array.isArray(p.availabilitySchedule) ? p.availabilitySchedule : [],
        availabilityMode: p.availabilityMode ?? 'INHERIT',
        isBuildYourOwn: p.isBuildYourOwn ?? false,
        autoScrollGroups: p.autoScrollGroups ?? false,
        buildYourOwnRecheiosLabel: p.buildYourOwnRecheiosLabel ?? null,
        buildYourOwnBasePrice: p.buildYourOwnBasePrice ?? null,
        buildYourOwnMinRecheios: p.buildYourOwnMinRecheios ?? null,
        buildYourOwnMaxRecheiosIncluded: p.buildYourOwnMaxRecheiosIncluded ?? null,
        buildYourOwnPricePerExtraRecheio: p.buildYourOwnPricePerExtraRecheio ?? null,
        buildYourOwnMaxExtrasIncluded: p.buildYourOwnMaxExtrasIncluded ?? null,
        buildYourOwnPricePerExtraAdicional: p.buildYourOwnPricePerExtraAdicional ?? null,
        buildYourOwnCustomGroups: Array.isArray(p.buildYourOwnCustomGroups) ? p.buildYourOwnCustomGroups : [],
        order: p.order ?? 0,
        categoryId: p.categoryId,
        trackStock: false,
        stockQty: null,
        lowStockThreshold: null,
        tags: publicProductTags(p.tags),
        salesChannel: p.salesChannel ?? 'BOTH',
        partyUnitCount: p.partyUnitCount ?? 1,
        category: p.category,
        variants: p.variants.map((v) => ({
          id: v.id,
          name: v.name,
          price: v.price,
          variantGroup: v.variantGroup,
        })),
        extras: p.extras.map((e) => ({
          id: e.id,
          name: e.name,
          price: e.price,
          kind: e.kind,
          groupKey: e.groupKey,
          isOutOfStock: e.isOutOfStock ?? false,
          chargeEvenIfIncluded: e.chargeEvenIfIncluded ?? false,
        })),
      }
    }

    return NextResponse.json({
      products: products.map(withDisplayPrice),
    })
  } catch (error) {
    console.error('Error fetching products:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar produtos' },
      { status: 500 }
    )
  }
}

