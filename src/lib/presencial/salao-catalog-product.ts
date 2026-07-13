/** Produto lançável com 1 toque no PDV/comanda (sem variantes, extras ou pizza multi-sabor). */
export type SalaoCatalogProductFlags = {
  isBuildYourOwn?: boolean
  variantCount?: number
  extraCount?: number
}

export type SalaoCatalogCategoryFlags = {
  pizzaMultiFlavorEnabled?: boolean
}

export function canQuickAddSalaoProduct(
  product: SalaoCatalogProductFlags,
  category: SalaoCatalogCategoryFlags
): boolean {
  if (product.isBuildYourOwn) return false
  if (category.pizzaMultiFlavorEnabled) return false
  if ((product.variantCount ?? 0) > 0) return false
  if ((product.extraCount ?? 0) > 0) return false
  return true
}

export function salaoCustomizeHint(product: SalaoCatalogProductFlags, category: SalaoCatalogCategoryFlags): string {
  if (category.pizzaMultiFlavorEnabled) {
    return 'Pizza com sabores/tamanhos — use o PDV de pedidos ou oriente o cliente no QR.'
  }
  if (product.isBuildYourOwn) return 'Monte seu prato — use o PDV de pedidos para personalizar.'
  if ((product.variantCount ?? 0) > 0 || (product.extraCount ?? 0) > 0) {
    return 'Item com variantes ou adicionais — use o PDV de pedidos (novo pedido) para personalizar.'
  }
  return 'Este item exige personalização.'
}
