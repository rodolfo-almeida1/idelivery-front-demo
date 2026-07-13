import { prisma } from '@/lib/prisma/client'
import { getAvailabilityStatus, shouldHideUnavailable } from '@/lib/menu/availability'
import { prepareProductForPublicMenu } from '@/lib/menu/complement-product-groups'
import { parseMenuComplementLibrary } from '@/lib/menu/menu-complement-library'
import { mapProductPublicFields } from '@/lib/menu/product-editor-meta'
import { PRISMA_PRODUCT_MENU_DELIVERY, PRISMA_PRODUCT_MENU_SALAO } from '@/lib/menu/menu-catalog-visibility'
import { isProductAvailableByRecipe } from '@/lib/inventory/stock-service'
import type { ComponentProps } from 'react'
import type { MenuClient } from '@/components/client/MenuClient'

type MenuClientProps = ComponentProps<typeof MenuClient>

export type PublicMenuCatalogTenant = MenuClientProps['tenant']
export type PublicMenuCatalogCategory = MenuClientProps['categories'][number]

export type PublicMenuCatalogChannel = 'delivery' | 'salao'

export async function loadPublicMenuCatalogForTenant(
  tenantId: string,
  options?: { channel?: PublicMenuCatalogChannel }
): Promise<{ tenant: PublicMenuCatalogTenant; categories: PublicMenuCatalogCategory[] } | null> {
  const visibilityWhere =
    options?.channel === 'salao'
      ? PRISMA_PRODUCT_MENU_SALAO
      : options?.channel === 'delivery'
        ? PRISMA_PRODUCT_MENU_DELIVERY
        : {}
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true,
      name: true,
      slug: true,
      logo: true,
      primaryColor: true,
      secondaryColor: true,
      menuBackgroundImage: true,
      menuTheme: true,
      menuHeaderStyle: true,
      menuHeaderBackgroundImage: true,
      menuHeaderBackgroundImageMobile: true,
      menuHeaderShowStoreName: true,
      buttonColor: true,
      businessType: true,
      menuHideZeroPrices: true,
      menuShowProductImages: true,
      menuComplementLibrary: true,
      pizzaCategoryMixSurchargeRules: true,
    },
  })

  if (!tenant) return null

  const complementLibrary = parseMenuComplementLibrary(tenant.menuComplementLibrary)

  const categories = await prisma.category.findMany({
    where: { tenantId, isActive: true },
    orderBy: { order: 'asc' },
    select: {
      id: true,
      name: true,
      description: true,
      menuTemplateKey: true,
      defaultOptionGroups: true,
      pizzaMultiFlavorEnabled: true,
      pizzaMultiFlavorMaxSlots: true,
      pizzaMultiFlavorPricingMode: true,
      pizzaMultiFlavorRestrictToSameCategory: true,
      availabilityEnabled: true,
      availabilitySchedule: true,
      availabilityMode: true,
      products: {
        where: {
          isActive: true,
          ...visibilityWhere,
          OR: [
            { trackStock: false },
            { AND: [{ trackStock: true }, { stockQty: { gt: 0 } }] },
            { stockQty: null },
          ],
        },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          name: true,
          description: true,
          image: true,
          price: true,
          comparePrice: true,
          discountPercent: true,
          catalogDiscountType: true,
          discountFixedAmount: true,
          tags: true,
          isFeatured: true,
          availabilityEnabled: true,
          availabilitySchedule: true,
          availabilityMode: true,
          isBuildYourOwn: true,
          autoScrollGroups: true,
          buildYourOwnRecheiosLabel: true,
          buildYourOwnBasePrice: true,
          buildYourOwnMinRecheios: true,
          buildYourOwnMaxRecheiosIncluded: true,
          buildYourOwnPricePerExtraRecheio: true,
          buildYourOwnMaxExtrasIncluded: true,
          buildYourOwnPricePerExtraAdicional: true,
          buildYourOwnCustomGroups: true,
          trackStock: true,
          stockQty: true,
          recipeItems: {
            select: {
              quantity: true,
              ingredient: {
                select: {
                  id: true,
                  name: true,
                  unit: true,
                  trackStock: true,
                  stockQty: true,
                },
              },
            },
          },
          variants: {
            where: { isActive: true },
            select: { id: true, name: true, price: true, variantGroup: true },
          },
          extras: {
            where: { isActive: true, isOutOfStock: false },
            select: {
              id: true,
              name: true,
              price: true,
              maxQuantity: true,
              kind: true,
              groupKey: true,
              isOutOfStock: true,
              chargeEvenIfIncluded: true,
            },
          },
        },
      },
    },
  })

  const mapped = categories
    .map((category) => {
      const categoryAvailability = getAvailabilityStatus(category)
      if (shouldHideUnavailable(categoryAvailability)) return null
      const products = category.products
        .map((product) => {
          const productAvailability = getAvailabilityStatus(product, category)
          if (shouldHideUnavailable(productAvailability)) return null
          if (
            !isProductAvailableByRecipe({
              id: product.id,
              name: product.name,
              trackStock: product.trackStock,
              stockQty: product.stockQty,
              recipeItems: product.recipeItems,
            })
          ) {
            return null
          }
          const prepared = prepareProductForPublicMenu(product, complementLibrary)
          return {
            ...prepared,
            ...mapProductPublicFields(prepared),
            availabilityUnavailable: !productAvailability.available,
          }
        })
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
      if (products.length === 0) return null
      return {
        ...category,
        availabilityUnavailable: !categoryAvailability.available,
        products,
      }
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c))

  return {
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logo: tenant.logo,
      primaryColor: tenant.primaryColor,
      secondaryColor: tenant.secondaryColor,
      menuBackgroundImage: tenant.menuBackgroundImage,
      menuTheme: tenant.menuTheme,
      menuHeaderStyle: tenant.menuHeaderStyle,
      menuHeaderBackgroundImage: tenant.menuHeaderBackgroundImage,
      menuHeaderBackgroundImageMobile: tenant.menuHeaderBackgroundImageMobile,
      menuHeaderShowStoreName: tenant.menuHeaderShowStoreName,
      buttonColor: tenant.buttonColor,
      businessType: tenant.businessType,
      menuHideZeroPrices: tenant.menuHideZeroPrices,
      menuShowProductImages: tenant.menuShowProductImages,
      pizzaCategoryMixSurchargeRules: tenant.pizzaCategoryMixSurchargeRules,
    },
    categories: mapped,
  }
}
