import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import { getAvailabilityStatus } from '@/lib/menu/availability'
import { requirePresencialComandasApi } from '@/lib/presencial/presencial-api-access'
import { canQuickAddSalaoProduct } from '@/lib/presencial/salao-catalog-product'
import {
  PRISMA_PRODUCT_MENU_SALAO,
  productVisibleOnSalaoMenu,
} from '@/lib/menu/menu-catalog-visibility'

export async function GET(request: NextRequest) {
  try {
    const gate = await requirePresencialComandasApi(request)
    if (!gate.ok) return gate.response

    const categories = await prisma.category.findMany({
      where: { tenantId: gate.access.tenantId, isActive: true },
      orderBy: { order: 'asc' },
      select: {
        id: true,
        name: true,
        availabilityEnabled: true,
        availabilitySchedule: true,
        availabilityMode: true,
        pizzaMultiFlavorEnabled: true,
        salaoAutoSendKitchen: true,
        products: {
          where: { isActive: true, ...PRISMA_PRODUCT_MENU_SALAO },
          orderBy: { order: 'asc' },
            select: {
            id: true,
            name: true,
            menuVisibility: true,
            price: true,
            image: true,
            isBuildYourOwn: true,
            availabilityEnabled: true,
            availabilitySchedule: true,
            availabilityMode: true,
            variants: { where: { isActive: true }, take: 1, select: { id: true } },
            extras: { where: { isActive: true }, take: 1, select: { id: true } },
          },
        },
      },
    })

    const available = categories
      .map((category) => {
        const products = category.products.filter(
          (product) =>
            productVisibleOnSalaoMenu(product.menuVisibility) &&
            getAvailabilityStatus(product, category).available
        )
        return products.length
          ? {
              id: category.id,
              name: category.name,
              salaoAutoSendKitchen: category.salaoAutoSendKitchen,
              pizzaMultiFlavorEnabled: category.pizzaMultiFlavorEnabled,
              products: products.map((p) => {
                const flags = {
                  isBuildYourOwn: p.isBuildYourOwn,
                  variantCount: p.variants.length,
                  extraCount: p.extras.length,
                }
                return {
                  id: p.id,
                  name: p.name,
                  price: p.price,
                  image: p.image,
                  quickAdd: canQuickAddSalaoProduct(flags, category),
                }
              }),
            }
          : null
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c))

    return NextResponse.json({ categories: available })
  } catch (error) {
    console.error('[presencial/catalog GET]', error)
    return NextResponse.json({ error: 'Erro ao carregar cardápio' }, { status: 500 })
  }
}
