/** Pedidos espelho criados ao fechar comanda — já contados via `Comanda` no resumo do caixa. */
export const PRESENCIAL_COMANDA_ORDER_PREFIX = 'presencial:'

export function isPresencialComandaMirrorOrder(externalOrderId: string | null | undefined): boolean {
  return (
    typeof externalOrderId === 'string' &&
    externalOrderId.startsWith(PRESENCIAL_COMANDA_ORDER_PREFIX)
  )
}
