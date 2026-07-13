import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { getAvailabilityStatus } from '@/lib/menu/availability'
import { productVisibleOnSalaoMenu, PRISMA_PRODUCT_MENU_SALAO } from '@/lib/menu/menu-catalog-visibility'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ productId: string }> }
) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const { productId } = await params
    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        tenantId: gate.access.tenantId,
        isActive: true,
        ...PRISMA_PRODUCT_MENU_SALAO,
      },
      select: {
        id: true,
        name: true,
        description: true,
        price: true,
        image: true,
        menuVisibility: true,
        isBuildYourOwn: true,
        buildYourOwnRecheiosLabel: true,
        buildYourOwnBasePrice: true,
        buildYourOwnMinRecheios: true,
        buildYourOwnMaxRecheiosIncluded: true,
        buildYourOwnPricePerExtraRecheio: true,
        buildYourOwnMaxExtrasIncluded: true,
        buildYourOwnPricePerExtraAdicional: true,
        buildYourOwnCustomGroups: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
        variants: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, price: true, variantGroup: true },
        },
        extras: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            price: true,
            kind: true,
            groupKey: true,
            maxQuantity: true,
            isOutOfStock: true,
            chargeEvenIfIncluded: true,
          },
        },
        category: {
          select: {
            id: true,
            name: true,
            pizzaMultiFlavorEnabled: true,
            availabilityEnabled: true,
            availabilitySchedule: true,
            availabilityMode: true,
          },
        },
      },
    })

    if (!product || !productVisibleOnSalaoMenu(product.menuVisibility)) {
      return NextResponse.json({ error: 'Produto não encontrado' }, { status: 404 })
    }

    if (!getAvailabilityStatus(product, product.category).available) {
      return NextResponse.json(
        { error: 'Produto fora do horário disponível agora' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      product: {
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        image: product.image,
        isBuildYourOwn: product.isBuildYourOwn ?? false,
        buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel,
        buildYourOwnBasePrice: product.buildYourOwnBasePrice,
        buildYourOwnMinRecheios: product.buildYourOwnMinRecheios,
        buildYourOwnMaxRecheiosIncluded: product.buildYourOwnMaxRecheiosIncluded,
        buildYourOwnPricePerExtraRecheio: product.buildYourOwnPricePerExtraRecheio,
        buildYourOwnMaxExtrasIncluded: product.buildYourOwnMaxExtrasIncluded,
        buildYourOwnPricePerExtraAdicional: product.buildYourOwnPricePerExtraAdicional,
        buildYourOwnCustomGroups: product.buildYourOwnCustomGroups,
        category: {
          id: product.category.id,
          name: product.category.name,
          pizzaMultiFlavorEnabled: product.category.pizzaMultiFlavorEnabled,
        },
        variants: product.variants,
        extras: product.extras,
      },
    })
  } catch (error) {
    console.error('[presencial/products GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar produto' }, { status: 500 })
  }
}
