import type { PrismaClient } from '@prisma/client'
import {
  complementItemToExtraFlags,
  type MenuComplementLibraryGroup,
} from '@/lib/menu/menu-complement-library'
import { buildStoredGroupsFromLibrary } from '@/lib/menu/complement-product-groups'
import { parseProductEditorMeta } from '@/lib/menu/product-editor-meta'

/**
 * Espelha grupos da biblioteca de complementos em ProductExtra (kind GROUP),
 * usado pelo cardápio público e pelo editor Brendi.
 */
export async function syncComplementLibraryToProduct(
  prisma: PrismaClient,
  productId: string,
  groupIds: string[],
  library: MenuComplementLibraryGroup[]
) {
  const libraryById = new Map(library.map((g) => [g.id, g]))
  const activeKeys = new Set<string>()

  for (const groupId of groupIds) {
    const lib = libraryById.get(groupId)
    if (!lib || lib.status === 'INACTIVE') continue
    activeKeys.add(lib.key)

    for (const item of lib.items) {
      const flags = complementItemToExtraFlags(item, lib.status)
      const existing = await prisma.productExtra.findFirst({
        where: {
          productId,
          kind: 'GROUP',
          groupKey: lib.key,
          name: item.name,
        },
      })
      if (existing) {
        await prisma.productExtra.update({
          where: { id: existing.id },
          data: {
            price: item.price,
            isOutOfStock: flags.isOutOfStock,
            isActive: flags.isActive,
          },
        })
      } else {
        await prisma.productExtra.create({
          data: {
            productId,
            name: item.name,
            price: item.price,
            kind: 'GROUP',
            groupKey: lib.key,
            isOutOfStock: flags.isOutOfStock,
            isActive: flags.isActive,
          },
        })
      }
    }
  }

  if (groupIds.length === 0) {
    await prisma.productExtra.updateMany({
      where: { productId, kind: 'GROUP' },
      data: { isActive: false },
    })
    return
  }

  await prisma.productExtra.updateMany({
    where: {
      productId,
      kind: 'GROUP',
      ...(activeKeys.size > 0 ? { groupKey: { notIn: [...activeKeys] } } : {}),
    },
    data: { isActive: false },
  })

  const storedGroups = buildStoredGroupsFromLibrary(groupIds, library)
  await prisma.product.update({
    where: { id: productId },
    data: { buildYourOwnCustomGroups: storedGroups },
  })
}

/** Atualiza extras + JSON dos produtos que usam um grupo da biblioteca (após editar o complemento). */
export async function resyncProductsUsingComplementGroup(
  prisma: PrismaClient,
  tenantId: string,
  groupId: string,
  library: MenuComplementLibraryGroup[]
) {
  const tag = `__complement_lib__:${groupId}`
  const products = await prisma.product.findMany({
    where: { tenantId, tags: { has: tag } },
    select: { id: true, tags: true, isFeatured: true },
  })
  for (const p of products) {
    const meta = parseProductEditorMeta(p.tags ?? [], Boolean(p.isFeatured))
    await syncComplementLibraryToProduct(prisma, p.id, meta.complementGroupIds, library)
  }
}
