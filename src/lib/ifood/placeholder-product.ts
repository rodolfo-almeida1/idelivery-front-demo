import { prisma } from '@/lib/prisma/client'

const INTERNAL_CATEGORY_NAME = '__integration_ifood__'
const PLACEHOLDER_PRODUCT_NAME = 'Item importado (iFood)'

/**
 * Garante categoria interna + produto placeholder e associa à integração (para linhas com preço do payload).
 */
export async function ensureIfoodPlaceholderProductId(tenantId: string): Promise<string> {
  const existing = await prisma.tenantIfoodIntegration.findUnique({
    where: { tenantId },
    select: { placeholderProductId: true },
  })
  if (existing?.placeholderProductId) {
    const p = await prisma.product.findFirst({
      where: { id: existing.placeholderProductId, tenantId },
      select: { id: true },
    })
    if (p) return p.id
  }

  let category = await prisma.category.findFirst({
    where: { tenantId, name: INTERNAL_CATEGORY_NAME },
    select: { id: true },
  })
  if (!category) {
    category = await prisma.category.create({
      data: {
        tenantId,
        name: INTERNAL_CATEGORY_NAME,
        isActive: false,
        order: 99999,
      },
      select: { id: true },
    })
  }

  const product = await prisma.product.create({
    data: {
      tenantId,
      categoryId: category.id,
      name: PLACEHOLDER_PRODUCT_NAME,
      description: 'Linhas de pedidos importados do iFood; não usar no cardápio público.',
      price: 0,
      isActive: false,
      trackStock: false,
    },
    select: { id: true },
  })

  await prisma.tenantIfoodIntegration.upsert({
    where: { tenantId },
    create: {
      tenantId,
      enabled: false,
      placeholderProductId: product.id,
    },
    update: { placeholderProductId: product.id },
  })

  return product.id
}
