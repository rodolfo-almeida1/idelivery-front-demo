import { prisma } from '@/lib/prisma/client'
import { normalizeAllComplementsToLibraryForTenant } from '@/lib/menu/normalize-all-complements-to-library'
import type { NormalizedMenu } from './types'

function menuImportLookupKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export type ApplyMenuResult = {
  categoriesCount: number
  productsCount: number
  variantsCount: number
  extrasCount: number
}

/**
 * Persiste um NormalizedMenu no banco do tenant.
 * Extrai a lógica de escrita do POST /api/menu-import para poder
 * ser reutilizada em jobs assíncronos (trial provisioning, fila admin, etc.).
 */
export async function applyNormalizedMenuToTenant(input: {
  tenantId: string
  menu: NormalizedMenu
  overwriteExisting?: boolean
}): Promise<ApplyMenuResult> {
  const { tenantId, menu, overwriteExisting = false } = input

  const result = await prisma.$transaction(async (tx) => {
    if (overwriteExisting) {
      await tx.productExtra.updateMany({ where: { product: { tenantId } }, data: { isActive: false } })
      await tx.productVariant.updateMany({ where: { product: { tenantId } }, data: { isActive: false } })
      await tx.product.updateMany({ where: { tenantId }, data: { isActive: false } })
    }

    let categoriesCount = 0
    let productsCount = 0
    let variantsCount = 0
    let extrasCount = 0

    const existingCategories = await tx.category.findMany({
      where: { tenantId },
      select: { id: true, name: true },
    })
    const categoryByName = new Map<string, { id: string; name: string }>(
      existingCategories.map((c) => [menuImportLookupKey(c.name), c])
    )

    for (const category of menu.categories) {
      const categoryKey = menuImportLookupKey(category.name)
      const existingCategory = categoryByName.get(categoryKey) || null
      const categoryRecord = existingCategory
        ? await tx.category.update({
            where: { id: existingCategory.id },
            data: overwriteExisting
              ? { isActive: true, description: category.description || null }
              : { isActive: true },
          })
        : await tx.category.create({
            data: { tenantId, name: category.name, description: category.description || null, isActive: true },
          })
      if (!existingCategory) {
        categoriesCount += 1
        categoryByName.set(categoryKey, { id: categoryRecord.id, name: categoryRecord.name })
      }

      const existingProducts = await tx.product.findMany({
        where: { tenantId, categoryId: categoryRecord.id },
        select: { id: true, name: true, image: true },
      })
      const productByName = new Map<string, { id: string; name: string; image: string | null }>(
        existingProducts.map((p) => [menuImportLookupKey(p.name), p])
      )

      for (const product of category.products) {
        const productKey = menuImportLookupKey(product.name)
        const existingProduct = productByName.get(productKey) || null

        const productData = {
          description: product.description || null,
          price: product.price,
          image: product.image || null,
          isActive: product.isActive !== false,
          isBuildYourOwn: product.isBuildYourOwn === true,
          buildYourOwnRecheiosLabel: product.buildYourOwnRecheiosLabel || null,
          buildYourOwnBasePrice: product.buildYourOwnBasePrice != null ? Number(product.buildYourOwnBasePrice) : null,
          buildYourOwnMinRecheios: product.buildYourOwnMinRecheios != null ? Number(product.buildYourOwnMinRecheios) : null,
          buildYourOwnMaxRecheiosIncluded:
            product.buildYourOwnMaxRecheiosIncluded != null ? Number(product.buildYourOwnMaxRecheiosIncluded) : null,
          buildYourOwnPricePerExtraRecheio:
            product.buildYourOwnPricePerExtraRecheio != null ? Number(product.buildYourOwnPricePerExtraRecheio) : null,
          buildYourOwnMaxExtrasIncluded:
            product.buildYourOwnMaxExtrasIncluded != null ? Number(product.buildYourOwnMaxExtrasIncluded) : null,
          buildYourOwnPricePerExtraAdicional:
            product.buildYourOwnPricePerExtraAdicional != null ? Number(product.buildYourOwnPricePerExtraAdicional) : null,
          buildYourOwnCustomGroups: Array.isArray(product.buildYourOwnCustomGroups)
            ? product.buildYourOwnCustomGroups
            : [],
        }

        let productRecord: { id: string; name: string }
        if (existingProduct) {
          if (overwriteExisting) {
            productRecord = await tx.product.update({
              where: { id: existingProduct.id },
              data: productData,
              select: { id: true, name: true },
            })
          } else if (product.image && !existingProduct.image) {
            productRecord = await tx.product.update({
              where: { id: existingProduct.id },
              data: { image: product.image },
              select: { id: true, name: true },
            })
          } else {
            productRecord = existingProduct
          }
        } else {
          productRecord = await tx.product.create({
            data: { tenantId, categoryId: categoryRecord.id, name: product.name, ...productData },
            select: { id: true, name: true },
          })
        }

        if (!existingProduct) {
          productsCount += 1
          productByName.set(productKey, {
            id: productRecord.id,
            name: product.name,
            image: product.image || null,
          })
        } else if (product.image && !existingProduct.image) {
          productByName.set(productKey, {
            id: productRecord.id,
            name: product.name,
            image: product.image,
          })
        }

        if (Array.isArray(product.variants)) {
          for (const variant of product.variants) {
            const found = await tx.productVariant.findFirst({
              where: { productId: productRecord.id, name: variant.name, variantGroup: variant.group || null },
              select: { id: true },
            })
            if (found) {
              await tx.productVariant.update({
                where: { id: found.id },
                data: { isActive: true, price: variant.price || 0 },
              })
            } else {
              await tx.productVariant.create({
                data: {
                  productId: productRecord.id,
                  name: variant.name,
                  price: variant.price || 0,
                  variantGroup: variant.group || null,
                },
              })
              variantsCount += 1
            }
          }
        }

        if (Array.isArray(product.extras)) {
          for (const extra of product.extras) {
            const found = await tx.productExtra.findFirst({
              where: {
                productId: productRecord.id,
                name: extra.name,
                kind: extra.kind || 'EXTRA',
                groupKey: extra.groupKey || null,
              },
              select: { id: true },
            })
            if (found) {
              await tx.productExtra.update({
                where: { id: found.id },
                data: { isActive: true, price: extra.price || 0, kind: extra.kind || 'EXTRA', groupKey: extra.groupKey || null },
              })
            } else {
              await tx.productExtra.create({
                data: {
                  productId: productRecord.id,
                  name: extra.name,
                  price: extra.price || 0,
                  kind: extra.kind || 'EXTRA',
                  groupKey: extra.groupKey || null,
                },
              })
              extrasCount += 1
            }
          }
        }
      }
    }

    return { categoriesCount, productsCount, variantsCount, extrasCount }
  })

  try {
    const normalized = await normalizeAllComplementsToLibraryForTenant(prisma, tenantId, {
      log: (m) => console.log(m),
    })
    const { importedGroups, byoRecheios } = normalized
    if (
      importedGroups.productsUpdated > 0 ||
      importedGroups.groupsAppendedToLibrary > 0 ||
      byoRecheios.productsUpdated > 0 ||
      byoRecheios.groupsAppendedToLibrary > 0
    ) {
      console.log(
        `[apply-menu-to-tenant] complementos→editor: import ${importedGroups.productsUpdated} produto(s), +${importedGroups.groupsAppendedToLibrary} grupo(s); BYO ${byoRecheios.productsUpdated} produto(s), +${byoRecheios.groupsAppendedToLibrary} grupo(s)`
      )
    }
  } catch (e) {
    console.error('[apply-menu-to-tenant] normalizeAllComplementsToLibraryForTenant falhou:', e)
  }

  return result
}
