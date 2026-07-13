import { prisma } from '@/lib/prisma/client'

/** Carrinho elegível se algum produto ou sua categoria tiver frete grátis ativo. */
export async function cartQualifiesForItemFreeDelivery(
  tenantId: string,
  productIds: string[]
): Promise<boolean> {
  const unique = [...new Set(productIds.map((id) => id?.trim()).filter(Boolean))]
  if (!unique.length) return false

  const count = await prisma.product.count({
    where: {
      tenantId,
      id: { in: unique },
      OR: [{ freeDelivery: true }, { category: { freeDelivery: true } }],
    },
  })
  return count > 0
}
