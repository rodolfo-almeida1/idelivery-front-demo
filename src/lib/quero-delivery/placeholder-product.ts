import { prisma } from '@/lib/prisma/client'

const INTERNAL_CATEGORY_NAME = '__integration_quero_delivery__'
const PLACEHOLDER_PRODUCT_NAME = 'Item importado (Quero Delivery)'

export async function ensureQueroDeliveryPlaceholderProductId(tenantId: string): Promise<string> {
  const existing = await prisma.tenantQueroDeliveryIntegration.findUnique({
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
        order: 99998,
      },
      select: { id: true },
    })
  }

  const product = await prisma.product.create({
    data: {
      tenantId,
      categoryId: category.id,
      name: PLACEHOLDER_PRODUCT_NAME,
      description: 'Linhas de pedidos importados do Quero Delivery; não usar no cardápio público.',
      price: 0,
      isActive: false,
      trackStock: false,
    },
    select: { id: true },
  })

  await prisma.tenantQueroDeliveryIntegration.upsert({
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
