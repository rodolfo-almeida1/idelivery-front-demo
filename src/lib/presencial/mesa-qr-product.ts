/** Produto elegível para pedido no QR da mesa (sem montar pizza/BYO). */
export type MesaQrProductShape = {
  availabilityUnavailable?: boolean
  isBuildYourOwn?: boolean
  variants?: unknown[]
  extras?: unknown[]
}

export type MesaQrCategoryShape = {
  pizzaMultiFlavorEnabled?: boolean
}

/**
 * Itens simples: preço fixo, sem variantes/complementos.
 * Com `permitePersonalizar`, ainda bloqueia pizza multi e monte o seu (picker completo em fase 2).
 */
export function isMesaQrOrderableProduct(
  product: MesaQrProductShape,
  category: MesaQrCategoryShape,
  options?: { permitePersonalizar?: boolean }
): boolean {
  if (product.availabilityUnavailable) return false
  if (product.isBuildYourOwn) return false
  if (category.pizzaMultiFlavorEnabled) return false
  if (options?.permitePersonalizar) return true
  if ((product.variants?.length ?? 0) > 0) return false
  if ((product.extras?.length ?? 0) > 0) return false
  return true
}

export function mesaQrNeedsCustomizationPicker(
  product: MesaQrProductShape,
  category: MesaQrCategoryShape
): boolean {
  if (product.isBuildYourOwn || category.pizzaMultiFlavorEnabled) return false
  return (product.variants?.length ?? 0) > 0 || (product.extras?.length ?? 0) > 0
}
