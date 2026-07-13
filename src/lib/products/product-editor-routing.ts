/**
 * Decide se o item pode usar o modal rápido de “produto simples” (sem variações nem extras).
 *
 * Regra:
 * - `isBuildYourOwn` (monte seu pedido / opções estilo BYO) → sempre editor completo.
 * - Qualquer variação ativa ou extra ativo (recheio, grupo, adicional etc.) → editor completo,
 *   porque o modal simples não edita essas estruturas.
 * - Caso contrário → modal simples.
 *
 * Migrações de outro cardápio devem preencher `isBuildYourOwn` e relações `variants` / `extras`
 * de acordo com o sistema de origem; não há inferência mágica além desta regra.
 */
export type ProductEditorListItem = {
  isBuildYourOwn?: boolean | null
  variants?: readonly unknown[] | null
  extras?: readonly unknown[] | null
}

export function shouldUseSimpleProductModal(product: ProductEditorListItem): boolean {
  if (product.isBuildYourOwn) return false
  const v = product.variants?.length ?? 0
  const e = product.extras?.length ?? 0
  return v === 0 && e === 0
}
