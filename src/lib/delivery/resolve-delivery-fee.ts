/**
 * Taxa de entrega efetiva: zona/base menos isenção por subtotal mínimo (promo do lojista).
 */
export function resolveDeliveryFee(params: {
  orderType: string
  subtotal: number
  baseFee: number
  freeDeliveryMinOrderValue?: number | null
  /** Produto ou categoria do carrinho com frete grátis ativo */
  cartQualifiesForItemFreeDelivery?: boolean
}): { fee: number; waived: boolean } {
  const {
    orderType,
    subtotal,
    baseFee,
    freeDeliveryMinOrderValue,
    cartQualifiesForItemFreeDelivery,
  } = params
  const base = Math.max(0, Number(baseFee) || 0)
  if (orderType !== 'DELIVERY') {
    return { fee: 0, waived: false }
  }
  if (cartQualifiesForItemFreeDelivery) {
    return { fee: 0, waived: base > 0 }
  }
  const threshold = Number(freeDeliveryMinOrderValue)
  if (!Number.isFinite(threshold) || threshold <= 0) {
    return { fee: base, waived: false }
  }
  const sub = Math.max(0, Number(subtotal) || 0)
  if (sub >= threshold) {
    return { fee: 0, waived: true }
  }
  return { fee: base, waived: false }
}

export function formatFreeDeliveryPromoLabel(minValue: number): string {
  const v = Number(minValue)
  if (!Number.isFinite(v) || v <= 0) return ''
  return `Pedidos acima de R$ ${v.toFixed(2).replace('.', ',')} não cobramos taxa de entrega`
}
