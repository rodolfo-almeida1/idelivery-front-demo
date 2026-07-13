/** Aviso de estoque ao lançar no salão (não bloqueia). */

export function getProductStockWarning(product: {
  name: string
  trackStock: boolean
  stockQty: number | null
}): string | null {
  if (!product.trackStock) return null
  const qty = product.stockQty ?? 0
  if (qty <= 0) return `${product.name}: sem estoque no cadastro`
  if (qty <= 3) return `${product.name}: estoque baixo (${qty} un.)`
  return null
}
